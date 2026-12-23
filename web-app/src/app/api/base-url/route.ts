import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/api-url';

// La dirección de la API que lleva la orden de instalación de una base (Ajustes → Bases → Nueva base).
// El navegador solo conoce /api/backend; la base, en la Raspberry, tiene que hablar con la API directamente.
export function GET() {
  return NextResponse.json({ apiUrl: API_URL }, { headers: { 'Cache-Control': 'no-store' } });
}
