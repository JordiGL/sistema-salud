import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/persistence/prisma.service.js';
import { Prisma, type Device } from '../../generated/prisma/client.js';

export type { Device };

export interface NewDevice {
  profileId: string;
  name: string;
  tokenHash: string;
  createdById: string;
}

/** Un aparato Bluetooth tal y como lo ve la base. */
export interface Peripheral {
  address: string;
  name: string;
}

export interface Nearby {
  /** Cuándo los vio (ISO). */
  at: string;
  devices: Peripheral[];
}

export type DeviceStatus = Partial<
  Pick<Device, 'lastSeenAt' | 'lastReadingAt' | 'battery'>
> & { nearby?: Nearby };

/** Las consultas de la web van por perfil; la de una base, por el hash de su token. */
@Injectable()
export class DeviceRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: NewDevice): Promise<Device> {
    return this.prisma.device.create({ data });
  }

  /** Las del perfil que no están revocadas. */
  findByProfile(profileId: string): Promise<Device[]> {
    return this.prisma.device.findMany({
      where: { profileId, revokedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findActiveByTokenHash(tokenHash: string): Promise<Device | null> {
    return this.prisma.device.findFirst({
      where: { tokenHash, revokedAt: null },
    });
  }

  /** false si no hay una base activa con ese id en el perfil. */
  async update(
    profileId: string,
    id: string,
    data: { name?: string; revokedAt?: Date },
  ): Promise<boolean> {
    const { count } = await this.prisma.device.updateMany({
      where: { id, profileId, revokedAt: null },
      data,
    });
    return count > 0;
  }

  /** null quita la banda elegida. */
  async setBand(id: string, band: Peripheral | null): Promise<void> {
    await this.prisma.device.update({
      where: { id },
      data: { band: band ? { ...band } : Prisma.DbNull },
    });
  }

  async saveStatus(
    id: string,
    { nearby, ...data }: DeviceStatus,
  ): Promise<void> {
    await this.prisma.device.update({
      where: { id },
      data: {
        ...data,
        ...(nearby
          ? { nearby: nearby as unknown as Prisma.InputJsonValue }
          : {}),
      },
    });
  }
}
