import { buildManifest } from '@/lib/manifest';

export function GET(request: Request) {
  const lang = new URL(request.url).searchParams.get('lang');
  return Response.json(buildManifest(lang), {
    headers: { 'Content-Type': 'application/manifest+json' },
  });
}
