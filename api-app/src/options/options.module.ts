import { Module } from '@nestjs/common';
import { OptionsController } from './presentation/options.controller.js';
import { OptionsService } from './business/options.service.js';

@Module({
  controllers: [OptionsController],
  providers: [OptionsService],
})
export class OptionsModule {}
