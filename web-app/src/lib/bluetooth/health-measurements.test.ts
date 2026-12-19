import { describe, expect, it } from 'vitest';
import { float32, parseGlucose, parseTemperature } from './health-measurements';

const view = (...bytes: number[]) => new DataView(new Uint8Array(bytes).buffer);
const date = [0xea, 0x07, 12, 15, 9, 30, 0];

describe('glucosa', () => {
  it('en kg/L y en mol/L', () => {
    expect(parseGlucose(view(0x02, 1, 0, ...date, 100, 0xb0, 0x11))).toBe(100);
    expect(parseGlucose(view(0x06, 1, 0, ...date, 55, 0xc0, 0x11))).toBe(99);
  });

  it('sin concentración o fuera de lo creíble, nada', () => {
    expect(parseGlucose(view(0x00, 1, 0, ...date))).toBeNull();
    expect(parseGlucose(view(0x02, 1, 0, ...date, 1, 0xb0, 0x11))).toBeNull();
  });
});

describe('temperatura', () => {
  it('en °C y en °F', () => {
    expect(float32(view(110, 1, 0, 0xff), 0)).toBeCloseTo(36.6);
    expect(parseTemperature(view(0x00, 110, 1, 0, 0xff))).toBe(36.6);
    expect(parseTemperature(view(0x01, 0xda, 0x03, 0, 0xff))).toBe(37);
  });

  it('sin valor o absurda, nada', () => {
    expect(parseTemperature(view(0x00, 0xff, 0xff, 0x7f, 0x00))).toBeNull();
    expect(parseTemperature(view(0x00, 0x64, 0, 0, 0x00))).toBeNull();
  });
});
