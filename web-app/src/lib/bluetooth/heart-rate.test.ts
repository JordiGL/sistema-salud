import { describe, it, expect } from 'vitest';
import { isUsable, median, parseHeartRate } from './heart-rate';

const data = (...bytes: number[]) => new DataView(new Uint8Array(bytes).buffer);

describe('parseHeartRate', () => {
  it('lee el pulso de 8 bits sin dato de contacto', () => {
    expect(parseHeartRate(data(0x00, 72))).toEqual({ bpm: 72, contact: null });
  });

  it('lee el pulso de 16 bits', () => {
    expect(parseHeartRate(data(0x01, 0x2c, 0x01))).toEqual({ bpm: 300, contact: null });
  });

  it('indica si toca la piel', () => {
    expect(parseHeartRate(data(0x06, 87))).toEqual({ bpm: 87, contact: true });
    expect(parseHeartRate(data(0x04, 87))).toEqual({ bpm: 87, contact: false });
  });

  it('descarta un dato incompleto', () => {
    expect(parseHeartRate(data(0x00))).toBeNull();
    expect(parseHeartRate(data(0x01, 72))).toBeNull();
  });
});

describe('lecturas utilizables', () => {
  it('sin contacto, cero o fuera de rango no valen', () => {
    expect(isUsable({ bpm: 70, contact: true })).toBe(true);
    expect(isUsable({ bpm: 70, contact: null })).toBe(true);
    expect(isUsable({ bpm: 70, contact: false })).toBe(false);
    expect(isUsable({ bpm: 0, contact: null })).toBe(false);
    expect(isUsable({ bpm: 300, contact: null })).toBe(false);
  });

  it('la mediana no se va con un pico', () => {
    expect(median([70, 71, 200])).toBe(71);
    expect(median([70, 73])).toBe(72);
  });
});
