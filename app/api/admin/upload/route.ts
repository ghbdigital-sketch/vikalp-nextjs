import { NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { guard } from '@/lib/session';
import { dataDir, logActivity } from '@/lib/cms/store';

export const dynamic = 'force-dynamic';
const MAX = 2 * 1024 * 1024;

/** article images: JPG, PNG or WebP up to 2 MB, checked by file signature, stored in DATA_DIR/media */
export async function POST(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  const form = await req.formData().catch(() => null);
  const f = form?.get('file');
  if (!f || typeof f === 'string') return NextResponse.json({ error: 'No file received' }, { status: 400 });
  if (f.size > MAX) return NextResponse.json({ error: 'Image is larger than 2 MB. Please resize it (1200 px wide is plenty).' }, { status: 400 });
  const buf = Buffer.from(await f.arrayBuffer());
  const ext = buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg'
    : buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'png'
    : buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP' ? 'webp' : null;
  if (!ext) return NextResponse.json({ error: 'Only JPG, PNG or WebP images can be uploaded.' }, { status: 400 });
  const name = crypto.randomBytes(12).toString('hex') + '.' + ext;
  const dir = path.join(dataDir(), 'media');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), buf);
  await logActivity(g.username, 'uploaded image', '/media/' + name, f.name);
  return NextResponse.json({ url: '/media/' + name });
}
