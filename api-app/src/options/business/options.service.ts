import { Injectable } from '@nestjs/common';
import { OptionsRepository } from '../persistence/options.repository.js';

@Injectable()
export class OptionsService {
  constructor(private readonly repository: OptionsRepository) {}

  getContextOptions() {
    return this.repository.getContextOptions();
  }

  getLocationOptions() {
    return this.repository.getLocationOptions();
  }
}
