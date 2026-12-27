import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SettingsRepository } from '../persistence/settings.repository.js';
import { ALL_MEASURES } from './measures.js';
import { SettingsService } from './settings.service.js';
import {
  MAX_TEMPLATES,
  TEMPLATES_KEY,
  cleanTemplate,
  newTemplateId,
  parseTemplates,
  type ReportTemplate,
  type StoredTemplate,
} from './report-templates.js';

type Input = { name?: unknown; measures?: unknown };

const toTemplate = ({
  id,
  name,
  measures,
}: StoredTemplate): ReportTemplate => ({
  id,
  name,
  measures,
});

/** Plantillas de informe de un perfil (MEJORAS-32). */
@Injectable()
export class ReportTemplatesService {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly settings: SettingsService,
  ) {}

  async list(profileId: string): Promise<ReportTemplate[]> {
    return (await this.stored(profileId)).map(toTemplate);
  }

  async add(profileId: string, input: Input): Promise<ReportTemplate> {
    const templates = await this.stored(profileId);
    if (templates.length >= MAX_TEMPLATES) {
      throw new BadRequestException('REPORT_LIMIT');
    }
    const createdAt = new Date().toISOString();
    return this.save(profileId, templates, newTemplateId(), createdAt, input);
  }

  async update(
    profileId: string,
    id: string,
    input: Input,
  ): Promise<ReportTemplate> {
    const templates = await this.stored(profileId);
    const current = templates.find((t) => t.id === id);
    if (!current) throw new NotFoundException('REPORT_NOT_FOUND');
    return this.save(profileId, templates, id, current.createdAt, input);
  }

  /** Borra solo la plantilla: ningún registro depende de ella. */
  async remove(profileId: string, id: string): Promise<void> {
    if (!(await this.stored(profileId)).some((t) => t.id === id)) {
      throw new NotFoundException('REPORT_NOT_FOUND');
    }
    await this.repository.removeEntry(profileId, TEMPLATES_KEY, id);
  }

  private async stored(profileId: string): Promise<StoredTemplate[]> {
    return parseTemplates(
      await this.repository.getValue(profileId, TEMPLATES_KEY),
    );
  }

  private async save(
    profileId: string,
    templates: readonly StoredTemplate[],
    id: string,
    createdAt: string,
    input: Input,
  ): Promise<ReportTemplate> {
    // También las propias archivadas: una plantilla antigua las puede llevar.
    const own = await this.settings.getCustomMeasures(profileId);
    const { name, measures } = cleanTemplate(input, [
      ...ALL_MEASURES,
      ...own.map((m) => m.key),
    ]);
    if (
      templates.some(
        (t) => t.id !== id && t.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      throw new BadRequestException('REPORT_DUPLICATED');
    }
    // Solo esta entrada: dos plantillas guardadas a la vez no se pisan.
    await this.repository.mergeValue(profileId, TEMPLATES_KEY, {
      [id]: { name, measures, createdAt },
    });
    return { id, name, measures };
  }
}
