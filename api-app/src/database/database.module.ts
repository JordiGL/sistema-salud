import { Global, Module } from '@nestjs/common';
import { PrismaService } from './persistence/prisma.service.js';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class DatabaseModule {}
