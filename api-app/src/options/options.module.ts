import { Module } from '@nestjs/common';
import { OptionsController } from './presentation/options.controller.js';
import { OptionsService } from './business/options.service.js';
import { OptionsRepository } from './persistence/options.repository.js';

@Module({
  controllers: [OptionsController],
  providers: [OptionsService, OptionsRepository],
})
export class OptionsModule {}
