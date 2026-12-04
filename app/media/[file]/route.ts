import fs from 'node:fs/promises';
import path from 'node:path';
import { dataDir } from '@/lib/cms/store';

const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** public: images uploaded through the CMS */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const m = file.match(/^([a-f0-9]{24})\.(jpg|png|webp)$/);
  if (!m) return new Response('Not found', { status: 404 });
  try {
    const buf = await fs.readFile(path.join(dataDir(), 'media', file));
    return new Response(new Uint8Array(buf), { headers: { 'Content-Type': TYPES[m[2]], 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
