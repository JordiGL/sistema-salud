import { describe, expect, it } from 'vitest';
import { base64UrlToBytes } from './push';

describe('base64UrlToBytes', () => {
  it('convierte base64url (sin relleno) a bytes', () => {
    // "hola?" en base64url es "aG9sYT8"
    expect(Array.from(base64UrlToBytes('aG9sYT8'))).toEqual([104, 111, 108, 97, 63]);
    // "-" y "_" equivalen a "+" y "/"
    expect(Array.from(base64UrlToBytes('-_8'))).toEqual([251, 255]);
  });
});
