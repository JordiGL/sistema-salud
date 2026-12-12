// Solo para tests: hace de sensor de huella, con una clave real y respuestas WebAuthn válidas.
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
} from 'node:crypto';
import { isoBase64URL, isoCBOR } from '@simplewebauthn/server/helpers';
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';

const USER_PRESENT = 0x01;
const USER_VERIFIED = 0x04;
const HAS_CREDENTIAL = 0x40;

export function testAuthenticator(
  rpID = 'localhost',
  origin = 'http://localhost:3001',
) {
  const { publicKey, privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });
  const jwk = publicKey.export({ format: 'jwk' });
  const id = randomBytes(16);
  const credentialId = id.toString('base64url');

  // Clave pública en formato COSE (ES256).
  const cose = isoCBOR.encode(
    new Map<number, number | Uint8Array>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, isoBase64URL.toBuffer(jwk.x!)],
      [-3, isoBase64URL.toBuffer(jwk.y!)],
    ]),
  );

  return {
    credentialId,
    /**
     * Respuesta al entrar, firmada con la clave privada. `counter`: usos que dice llevar (las
     * huellas de Google y Apple dejan siempre 0).
     */
    login(
      challenge: string,
      verified = true,
      counter = 0,
    ): AuthenticationResponseJSON {
      const flags = USER_PRESENT | (verified ? USER_VERIFIED : 0);
      const uses = Buffer.alloc(4);
      uses.writeUInt32BE(counter);
      const authData = Buffer.concat([
        createHash('sha256').update(rpID).digest(),
        Buffer.from([flags]),
        uses,
      ]);
      const clientData = Buffer.from(
        JSON.stringify({ type: 'webauthn.get', challenge, origin }),
      );
      const signature = sign(
        'sha256',
        Buffer.concat([
          authData,
          createHash('sha256').update(clientData).digest(),
        ]),
        privateKey,
      );
      return {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: clientData.toString('base64url'),
          authenticatorData: authData.toString('base64url'),
          signature: signature.toString('base64url'),
        },
      };
    },
    /** Respuesta al registro; `verified: false` simula que no se comprobó la huella. */
    register(challenge: string, verified = true): RegistrationResponseJSON {
      const flags =
        USER_PRESENT | HAS_CREDENTIAL | (verified ? USER_VERIFIED : 0);
      const authData = Buffer.concat([
        createHash('sha256').update(rpID).digest(),
        Buffer.from([flags]),
        Buffer.alloc(4), // contador
        Buffer.alloc(16), // aaguid
        Buffer.from([0, id.length]),
        id,
        cose,
      ]);
      const attestationObject = isoCBOR.encode(
        new Map<string, string | Uint8Array | Map<string, string>>([
          ['fmt', 'none'],
          ['attStmt', new Map<string, string>()],
          ['authData', new Uint8Array(authData)],
        ]),
      );
      const clientData = JSON.stringify({
        type: 'webauthn.create',
        challenge,
        origin,
      });
      return {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: Buffer.from(clientData).toString('base64url'),
          attestationObject: isoBase64URL.fromBuffer(attestationObject),
          transports: ['internal'],
        },
      };
    },
  };
}
