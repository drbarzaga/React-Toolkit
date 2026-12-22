import satori from 'satori';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Resource } from './catalog';

const font = (weight: 400 | 700) => ({
  name: 'Albert Sans',
  data: readFileSync(resolve(`node_modules/@fontsource/albert-sans/files/albert-sans-latin-${weight}-normal.woff`)),
  weight,
  style: 'normal' as const,
});

const png = async (file: string, size: number) => {
  const image = await sharp(readFileSync(resolve(`public${file}`)), { density: 300 })
    .resize(size, size, { fit: 'contain', background: '#0000' })
    .png()
    .toBuffer();
  return `data:image/png;base64,${image.toString('base64')}`;
};

const el = (type: string, style: object, children?: unknown, props?: object) => ({ type, props: { style: { display: 'flex', ...style }, children, ...props } });

/** A page header as a 1200x630 card, for links shared on social networks */
export async function card(title: string, text: string, resources: Resource[]) {
  // sharp cannot read every format (.ico, some .avif): those logos are left out
  const own = resources.filter((r) => r.logo.startsWith('/logos/') && !r.logo.startsWith('/logos/official/'));
  const read = await Promise.all(own.map(async (r) => ({ src: await png(r.logo, 144).catch(() => null), dark: r.logoIsLight })));
  const logos = read.filter((l) => l.src).slice(0, 20);
  const mark = readFileSync(resolve('public/toolkit-icon.svg'));

  const page = el('div', { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'space-between', padding: '0 45px 0 64px', background: '#2447d8', color: '#fff', fontFamily: 'Albert Sans' }, [
    el('div', { flexDirection: 'column', width: 500 }, [
      el('div', { alignItems: 'center', gap: 16, fontSize: 32, fontWeight: 700 }, [
        el('div', { padding: 11, borderRadius: 14, background: '#fff' }, [
          el('img', { width: 36, height: 36 }, undefined, { src: `data:image/svg+xml;base64,${mark.toString('base64')}`, width: 36, height: 36 }),
        ]),
        'React Toolkit',
      ]),
      el('div', { marginTop: 44, fontSize: 76, fontWeight: 700, lineHeight: 1.04, letterSpacing: '-0.03em' }, title),
      el('div', { marginTop: 26, fontSize: 30, lineHeight: 1.35, color: '#dfe6ff' }, text),
    ]),
    el('div', { flexWrap: 'wrap', width: 516, gap: 12 }, logos.map(({ src, dark }) =>
      el('div', { width: 120, height: 99, alignItems: 'center', justifyContent: 'center', borderRadius: 20, background: dark ? '#1d222c' : '#fff' }, [
        el('img', { width: 62, height: 62 }, undefined, { src, width: 62, height: 62 }),
      ]),
    )),
  ]);

  const svg = await satori(page as Parameters<typeof satori>[0], { width: 1200, height: 630, fonts: [font(400), font(700)] });
  return new Response(new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer()), {
    headers: { 'Content-Type': 'image/png' },
  });
}
