import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/persistence/prisma.service.js';

@Injectable()
export class OptionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  getContextOptions() {
    return this.prisma.contextOption.findMany({ orderBy: { value: 'asc' } });
  }

  getLocationOptions() {
    return this.prisma.locationOption.findMany({ orderBy: { value: 'asc' } });
  }
}
