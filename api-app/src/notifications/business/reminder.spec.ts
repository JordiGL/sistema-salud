import { describe, it, expect } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { isReminderDue, parseReminderConfig } from './reminder.js';

// Invierno: Madrid = UTC+1. "2026-01-15T19:30:00Z" son las 20:30 en Madrid.
const at = (iso: string) => new Date(iso);
const config = { enabled: true, everyDays: 1, hour: 20, minute: 0 };

describe('isReminderDue', () => {
  it('cada día: avisa a las 20:00 si hoy no hay registro', () => {
    expect(
      isReminderDue({
        config,
        now: at('2026-01-15T19:30:00Z'),
        lastRecordAt: at('2026-01-14T09:00:00Z'),
        lastSentAt: null,
      }),
    ).toBe(true);
  });

  it('no avisa si ya hay registro hoy', () => {
    expect(
      isReminderDue({
        config,
        now: at('2026-01-15T19:30:00Z'),
        lastRecordAt: at('2026-01-15T08:00:00Z'),
        lastSentAt: null,
      }),
    ).toBe(false);
  });

  it('no avisa antes de la hora (hora de Madrid)', () => {
    // 18:59 UTC = 19:59 en Madrid.
    expect(
      isReminderDue({
        config,
        now: at('2026-01-15T18:59:00Z'),
        lastRecordAt: at('2026-01-10T08:00:00Z'),
        lastSentAt: null,
      }),
    ).toBe(false);
  });

  it('respeta los minutos: 20:30 no avisa a las 20:29, sí a las 20:30', () => {
    const half = { ...config, minute: 30 };
    const base = { config: half, lastRecordAt: null, lastSentAt: null };
    expect(isReminderDue({ ...base, now: at('2026-01-15T19:29:00Z') })).toBe(
      false,
    );
    expect(isReminderDue({ ...base, now: at('2026-01-15T19:30:00Z') })).toBe(
      true,
    );
  });

  it('como mucho un aviso al día', () => {
    expect(
      isReminderDue({
        config,
        now: at('2026-01-15T21:30:00Z'),
        lastRecordAt: at('2026-01-10T08:00:00Z'),
        lastSentAt: at('2026-01-15T19:05:00Z'),
      }),
    ).toBe(false);
  });

  it('cada 3 días: cuenta desde el último registro y luego desde el último aviso', () => {
    const every3 = { ...config, everyDays: 3 };
    const lastRecordAt = at('2026-01-12T09:00:00Z'); // lunes
    // Miércoles: solo 2 días.
    expect(
      isReminderDue({
        config: every3,
        now: at('2026-01-14T19:30:00Z'),
        lastRecordAt,
        lastSentAt: null,
      }),
    ).toBe(false);
    // Jueves: 3 días, avisa.
    expect(
      isReminderDue({
        config: every3,
        now: at('2026-01-15T19:30:00Z'),
        lastRecordAt,
        lastSentAt: null,
      }),
    ).toBe(true);
    // Avisó el jueves: el viernes no; el domingo (3 días después) sí.
    const lastSentAt = at('2026-01-15T19:30:00Z');
    expect(
      isReminderDue({
        config: every3,
        now: at('2026-01-16T19:30:00Z'),
        lastRecordAt,
        lastSentAt,
      }),
    ).toBe(false);
    expect(
      isReminderDue({
        config: every3,
        now: at('2026-01-18T19:30:00Z'),
        lastRecordAt,
        lastSentAt,
      }),
    ).toBe(true);
  });

  it('desactivado no avisa nunca', () => {
    expect(
      isReminderDue({
        config: { ...config, enabled: false },
        now: at('2026-01-15T19:30:00Z'),
        lastRecordAt: null,
        lastSentAt: null,
      }),
    ).toBe(false);
  });

  it('sin ningún registro avisa', () => {
    expect(
      isReminderDue({
        config,
        now: at('2026-01-15T19:30:00Z'),
        lastRecordAt: null,
        lastSentAt: null,
      }),
    ).toBe(true);
  });
});

describe('parseReminderConfig', () => {
  it('acepta una configuración válida', () => {
    expect(
      parseReminderConfig({ enabled: true, everyDays: 7, hour: 9, minute: 15 }),
    ).toEqual({ enabled: true, everyDays: 7, hour: 9, minute: 15 });
  });

  it('una configuración guardada sin minutos vale como en punto', () => {
    expect(
      parseReminderConfig({ enabled: true, everyDays: 7, hour: 9 }),
    ).toEqual({ enabled: true, everyDays: 7, hour: 9, minute: 0 });
  });

  it.each([
    { enabled: true, everyDays: 0, hour: 9 },
    { enabled: true, everyDays: 31, hour: 9 },
    { enabled: true, everyDays: 2, hour: 24 },
    { enabled: 'sí', everyDays: 2, hour: 9 },
    { enabled: true, everyDays: 1.5, hour: 9 },
    { enabled: true, everyDays: 1, hour: 9, minute: 60 },
  ])('rechaza %j', (input) => {
    expect(() => parseReminderConfig(input)).toThrow(BadRequestException);
  });
});
