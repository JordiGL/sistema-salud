import { Injectable } from '@nestjs/common';
import { User } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/persistence/prisma.service.js';

@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async bumpSessionVersion(id: string): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { sessionVersion: { increment: 1 } },
    });
  }
}
