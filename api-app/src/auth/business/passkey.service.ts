import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { PasskeyRepository } from '../persistence/passkey.repository.js';
import { UserRepository } from '../persistence/user.repository.js';
import { EMAIL_LIMIT, LoginRateLimiter } from './login-rate-limiter.js';
import { passkeyConfig } from './passkey.config.js';
import { AuthService } from './auth.service.js';

const RP_NAME = 'Vital.ai';
const CHALLENGE_TTL = '5m';

interface ChallengeToken {
  use: 'register' | 'login';
  challenge: string;
  /** Cuenta que está registrando; al entrar todavía no se sabe cuál es. */
  sub?: string;
  /** Cuándo se pidió (ms): un reto no vale si la huella ya se ha usado después. */
  issuedAt: number;
}

@Injectable()
export class PasskeyService {
  constructor(
    private readonly passkeys: PasskeyRepository,
    private readonly users: UserRepository,
    private readonly limiter: LoginRateLimiter,
    private readonly jwt: JwtService,
    private readonly env: ConfigService,
    private readonly auth: AuthService,
  ) {}

  /** Huellas de la cuenta, sin las claves. */
  async list(userId: string) {
    const passkeys = await this.passkeys.findByUser(userId);
    return passkeys.map(({ id, deviceName, createdAt, lastUsedAt }) => ({
      id,
      deviceName,
      createdAt,
      lastUsedAt,
    }));
  }

  async remove(userId: string, id: string): Promise<void> {
    if (!(await this.passkeys.delete(userId, id))) {
      throw new NotFoundException();
    }
  }

  /**
   * Primer paso para activar la huella. Se pide la contraseña para que quien encuentre
   * la sesión abierta no pueda añadir la suya (con límite de intentos).
   */
  async registrationOptions(userId: string, password: string) {
    const { rpID } = this.config();
    await this.limiter.hit(`passkey:${userId}`, EMAIL_LIMIT);
    const user = await this.users.findById(userId);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw new BadRequestException('WRONG_PASSWORD');
    }
    const existing = await this.passkeys.findByUser(userId);
    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID,
      userID: new TextEncoder().encode(user.id),
      userName: user.email,
      userDisplayName: user.name ?? user.email,
      // El mismo dispositivo no se registra dos veces.
      excludeCredentials: existing.map((p) => ({
        id: p.id,
        transports: p.transports as AuthenticatorTransport[],
      })),
      authenticatorSelection: {
        // El sensor del propio dispositivo, y que ofrezca la cuenta sin escribir el correo.
        authenticatorAttachment: 'platform',
        residentKey: 'required',
        userVerification: 'required',
      },
    });
    const challengeToken = await this.signChallenge({
      use: 'register',
      sub: userId,
      challenge: options.challenge,
    });
    return { options, challengeToken };
  }

  /** Segundo paso: comprueba lo que responde el dispositivo y guarda su clave pública. */
  async register(
    userId: string,
    challengeToken: string,
    response: RegistrationResponseJSON,
    deviceName: string,
  ) {
    const { rpID, origin } = this.config();
    const { challenge, sub } = await this.readChallenge(
      challengeToken,
      'register',
    );
    if (sub !== userId) {
      throw new BadRequestException('PASSKEY_CHALLENGE_EXPIRED');
    }

    let verified: Awaited<ReturnType<typeof verifyRegistrationResponse>>;
    try {
      verified = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
      });
    } catch {
      throw new BadRequestException('PASSKEY_INVALID');
    }
    if (!verified.verified) {
      throw new BadRequestException('PASSKEY_INVALID');
    }

    const { credential } = verified.registrationInfo;
    if (await this.passkeys.findById(credential.id)) {
      throw new ConflictException('PASSKEY_EXISTS');
    }
    await this.passkeys.create({
      id: credential.id,
      userId,
      publicKey: isoBase64URL.fromBuffer(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ?? [],
      deviceName,
    });
    return this.list(userId);
  }

  /** Primer paso para entrar: un reto, sin decir de qué cuenta. */
  async loginOptions() {
    const { rpID } = this.config();
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: 'required',
    });
    const challengeToken = await this.signChallenge({
      use: 'login',
      challenge: options.challenge,
    });
    return { options, challengeToken };
  }

  /**
   * Entra con la huella: la firma tiene que casar con una clave guardada de una cuenta
   * activa. Cualquier fallo es el mismo 401, sin decir cuál.
   */
  async login(challengeToken: string, response: AuthenticationResponseJSON) {
    const { rpID, origin } = this.config();
    const rejected = new UnauthorizedException('PASSKEY_REJECTED');
    const { challenge, issuedAt } = await this.readChallenge(
      challengeToken,
      'login',
    ).catch(() => {
      throw rejected;
    });

    const passkey =
      typeof response.id === 'string'
        ? await this.passkeys.findById(response.id)
        : null;
    const user = passkey ? await this.users.findById(passkey.userId) : null;
    if (!passkey || !user || user.disabledAt) throw rejected;

    let newCounter: number;
    try {
      const result = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: {
          id: passkey.id,
          publicKey: isoBase64URL.toBuffer(passkey.publicKey),
          counter: passkey.counter,
          transports: passkey.transports,
        },
      });
      if (!result.verified) throw rejected;
      newCounter = result.authenticationInfo.newCounter;
    } catch {
      throw rejected;
    }

    const now = new Date();
    const fresh = await this.passkeys.markUsed(
      passkey.id,
      newCounter,
      new Date(issuedAt),
      now,
    );
    if (!fresh) throw rejected;
    return this.auth.startSession(user, now);
  }

  private config() {
    const config = passkeyConfig({
      NODE_ENV: process.env.NODE_ENV,
      WEBAUTHN_RP_ID: this.env.get<string>('WEBAUTHN_RP_ID'),
      WEBAUTHN_ORIGIN: this.env.get<string>('WEBAUTHN_ORIGIN'),
    });
    if (!config) {
      throw new ServiceUnavailableException('PASSKEYS_NOT_CONFIGURED');
    }
    return config;
  }

  /**
   * Clave distinta de la de las sesiones: un reto firmado nunca debe servir como token
   * de acceso.
   */
  private challengeSecret(): string {
    return `${this.env.get<string>('JWT_SECRET')}:passkey`;
  }

  private signChallenge(payload: Omit<ChallengeToken, 'issuedAt'>) {
    return this.jwt.signAsync(
      { ...payload, issuedAt: Date.now() },
      { secret: this.challengeSecret(), expiresIn: CHALLENGE_TTL },
    );
  }

  private async readChallenge(
    token: string,
    use: ChallengeToken['use'],
  ): Promise<ChallengeToken> {
    let payload: ChallengeToken;
    try {
      payload = await this.jwt.verifyAsync<ChallengeToken>(token, {
        secret: this.challengeSecret(),
      });
    } catch {
      throw new BadRequestException('PASSKEY_CHALLENGE_EXPIRED');
    }
    if (payload.use !== use) {
      throw new BadRequestException('PASSKEY_CHALLENGE_EXPIRED');
    }
    return payload;
  }
}
