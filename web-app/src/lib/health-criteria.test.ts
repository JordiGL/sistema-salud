import { describe, it, expect } from 'vitest';
import { HealthCriteria } from './health-criteria';

describe('HealthCriteria', () => {
  it.each([
    [129, 'normal'],
    [130, 'warning'],
    [139, 'warning'],
    [140, 'danger'],
  ])('sistólica %i → %s', (value, expected) => {
    expect(HealthCriteria.getSystolicStatus(value)).toBe(expected);
  });

  it.each([
    [84, 'normal'],
    [85, 'warning'],
    [90, 'danger'],
  ])('diastólica %i → %s', (value, expected) => {
    expect(HealthCriteria.getDiastolicStatus(value)).toBe(expected);
  });

  it.each([
    [44, 'danger'],
    [45, 'warning'],
    [60, 'normal'],
    [100, 'normal'],
    [101, 'warning'],
    [121, 'danger'],
  ])('pulso %i → %s', (value, expected) => {
    expect(HealthCriteria.getPulseStatus(value)).toBe(expected);
  });

  it.each([
    [92, 'danger'],
    [93, 'warning'],
    [95, 'normal'],
  ])('SpO2 %i → %s', (value, expected) => {
    expect(HealthCriteria.getSpO2Status(value)).toBe(expected);
  });

  it('el peor estado tiene prioridad', () => {
    expect(HealthCriteria.getWorstStatus(['normal', 'warning'])).toBe('warning');
    expect(HealthCriteria.getWorstStatus(['warning', 'danger', 'normal'])).toBe('danger');
    expect(HealthCriteria.getWorstStatus([])).toBe('normal');
  });
});
