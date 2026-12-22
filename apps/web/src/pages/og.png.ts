import type { APIRoute } from 'astro';
import satori from 'satori';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { categoriesLabel, resourcesLabel } from '../lib/catalog';

export const prerender = true;

const fontBold = readFileSync(
  resolve('node_modules/@fontsource/geist/files/geist-latin-700-normal.woff')
);
const fontRegular = readFileSync(
  resolve('node_modules/@fontsource/geist/files/geist-latin-400-normal.woff')
);

async function getLogoDataUri(size: number): Promise<string> {
  const svgContent = readFileSync(resolve('public/toolkit-icon.svg'));
  const pngBuffer = await sharp(svgContent).resize(size, size).png().toBuffer();
  return `data:image/png;base64,${pngBuffer.toString('base64')}`;
}

export const GET: APIRoute = async () => {
  const [logoSmall, logoBig] = await Promise.all([
    getLogoDataUri(40),
    getLogoDataUri(100),
  ]);

  const svg = await satori(
    {
      type: 'div',
      props: {
        style: {
          width: '100%',
          height: '100%',
          display: 'flex',
          fontFamily: 'Geist, sans-serif',
          position: 'relative',
          overflow: 'hidden',
          // Rich gradient background — dark navy to near-black
          background: 'linear-gradient(135deg, #06080f 0%, #080e1c 40%, #060d18 70%, #08090e 100%)',
        },
        children: [

          /* ── Dot grid ── */
          {
            type: 'div',
            props: {
              style: {
                position: 'absolute',
                inset: 0,
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
                backgroundSize: '30px 30px',
              },
            },
          },

          /* ── Cyan glow — top right ── */
          {
            type: 'div',
            props: {
              style: {
                position: 'absolute',
                top: '-200px',
                right: '-60px',
                width: '680px',
                height: '680px',
                borderRadius: '50%',
                background: 'radial-gradient(ellipse at 60% 40%, rgba(97,218,251,0.22) 0%, rgba(97,218,251,0.07) 40%, transparent 70%)',
              },
            },
          },

          /* ── Purple glow — bottom left ── */
          {
            type: 'div',
            props: {
              style: {
                position: 'absolute',
                bottom: '-180px',
                left: '-80px',
                width: '500px',
                height: '500px',
                borderRadius: '50%',
                background: 'radial-gradient(ellipse at center, rgba(99,102,241,0.14) 0%, rgba(99,102,241,0.04) 50%, transparent 75%)',
              },
            },
          },

          /* ── Top gradient line ── */
          {
            type: 'div',
            props: {
              style: {
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '1px',
                background: 'linear-gradient(90deg, transparent 0%, rgba(97,218,251,0.5) 30%, rgba(167,139,250,0.35) 70%, transparent 100%)',
              },
            },
          },

          /* ── Bottom accent line ── */
          {
            type: 'div',
            props: {
              style: {
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: '3px',
                background: 'linear-gradient(90deg, transparent 0%, #61dafb 25%, #818cf8 55%, #a78bfa 75%, transparent 100%)',
              },
            },
          },

          /* ── Vertical divider ── */
          {
            type: 'div',
            props: {
              style: {
                position: 'absolute',
                top: '60px',
                bottom: '60px',
                left: '760px',
                width: '1px',
                background: 'linear-gradient(to bottom, transparent, rgba(255,255,255,0.06) 30%, rgba(255,255,255,0.06) 70%, transparent)',
              },
            },
          },

          /* ══ LEFT COLUMN — text content ══ */
          {
            type: 'div',
            props: {
              style: {
                position: 'absolute',
                top: 0,
                left: 0,
                width: '760px',
                bottom: 0,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                padding: '64px 72px',
              },
              children: [

                /* Brand row: small logo + name */
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      marginBottom: '32px',
                    },
                    children: [
                      {
                        type: 'img',
                        props: {
                          src: logoSmall,
                          width: 28,
                          height: 28,
                          style: { display: 'flex', opacity: 0.9 },
                        },
                      },
                      {
                        type: 'span',
                        props: {
                          style: {
                            fontSize: '17px',
                            fontWeight: 700,
                            color: 'rgba(241,245,249,0.55)',
                            letterSpacing: '-0.01em',
                          },
                          children: 'ReactToolkit',
                        },
                      },
                      {
                        type: 'span',
                        props: {
                          style: {
                            fontSize: '11px',
                            fontWeight: 400,
                            color: 'rgba(241,245,249,0.25)',
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                            marginLeft: '4px',
                          },
                          children: '· VS Code Extension',
                        },
                      },
                    ],
                  },
                },

                /* Main headline — line 1 */
                {
                  type: 'div',
                  props: {
                    style: {
                      fontSize: '66px',
                      fontWeight: 700,
                      color: '#f1f5f9',
                      letterSpacing: '-0.03em',
                      lineHeight: 1.08,
                      marginBottom: '4px',
                    },
                    children: 'Every React resource',
                  },
                },

                /* Main headline — line 2 (cyan accent) */
                {
                  type: 'div',
                  props: {
                    style: {
                      fontSize: '66px',
                      fontWeight: 700,
                      color: '#61dafb',
                      letterSpacing: '-0.03em',
                      lineHeight: 1.08,
                      marginBottom: '36px',
                    },
                    children: 'you\'ll ever need.',
                  },
                },

                /* Tagline */
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0px',
                      marginBottom: '44px',
                    },
                    children: [
                      {
                        type: 'span',
                        props: {
                          style: {
                            fontSize: '19px',
                            fontWeight: 400,
                            color: 'rgba(241,245,249,0.38)',
                            letterSpacing: '-0.01em',
                            lineHeight: 1.55,
                          },
                          children: 'Curated libraries, tools, and docs — instantly searchable,',
                        },
                      },
                      {
                        type: 'span',
                        props: {
                          style: {
                            fontSize: '19px',
                            fontWeight: 400,
                            color: 'rgba(241,245,249,0.38)',
                            letterSpacing: '-0.01em',
                            lineHeight: 1.55,
                          },
                          children: 'right inside your editor.',
                        },
                      },
                    ],
                  },
                },

                /* Stats row */
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                    },
                    children: [
                      /* Stat pill: Resources */
                      {
                        type: 'div',
                        props: {
                          style: {
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            padding: '12px 24px',
                            borderRadius: '12px',
                            background: 'rgba(97,218,251,0.07)',
                            border: '1px solid rgba(97,218,251,0.15)',
                          },
                          children: [
                            {
                              type: 'span',
                              props: {
                                style: { fontSize: '22px', fontWeight: 700, color: '#61dafb', lineHeight: 1 },
                                children: resourcesLabel,
                              },
                            },
                            {
                              type: 'span',
                              props: {
                                style: { fontSize: '10px', fontWeight: 400, color: 'rgba(241,245,249,0.3)', letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: '4px' },
                                children: 'Resources',
                              },
                            },
                          ],
                        },
                      },
                      /* Stat pill: Categories */
                      {
                        type: 'div',
                        props: {
                          style: {
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            padding: '12px 24px',
                            borderRadius: '12px',
                            background: 'rgba(129,140,248,0.07)',
                            border: '1px solid rgba(129,140,248,0.15)',
                          },
                          children: [
                            {
                              type: 'span',
                              props: {
                                style: { fontSize: '22px', fontWeight: 700, color: '#818cf8', lineHeight: 1 },
                                children: categoriesLabel,
                              },
                            },
                            {
                              type: 'span',
                              props: {
                                style: { fontSize: '10px', fontWeight: 400, color: 'rgba(241,245,249,0.3)', letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: '4px' },
                                children: 'Categories',
                              },
                            },
                          ],
                        },
                      },
                      /* Stat pill: Free */
                      {
                        type: 'div',
                        props: {
                          style: {
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            padding: '12px 24px',
                            borderRadius: '12px',
                            background: 'rgba(52,211,153,0.07)',
                            border: '1px solid rgba(52,211,153,0.15)',
                          },
                          children: [
                            {
                              type: 'span',
                              props: {
                                style: { fontSize: '22px', fontWeight: 700, color: '#34d399', lineHeight: 1 },
                                children: 'Free',
                              },
                            },
                            {
                              type: 'span',
                              props: {
                                style: { fontSize: '10px', fontWeight: 400, color: 'rgba(241,245,249,0.3)', letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: '4px' },
                                children: 'Forever',
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },

              ],
            },
          },

          /* ══ RIGHT COLUMN — logo visual ══ */
          {
            type: 'div',
            props: {
              style: {
                position: 'absolute',
                top: 0,
                left: '760px',
                right: 0,
                bottom: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '20px',
              },
              children: [

                /* Outer glow ring */
                {
                  type: 'div',
                  props: {
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '200px',
                      height: '200px',
                      borderRadius: '50%',
                      background: 'radial-gradient(ellipse at center, rgba(97,218,251,0.15) 0%, rgba(97,218,251,0.04) 55%, transparent 80%)',
                      border: '1px solid rgba(97,218,251,0.1)',
                    },
                    children: [
                      /* Inner icon container */
                      {
                        type: 'div',
                        props: {
                          style: {
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '108px',
                            height: '108px',
                            borderRadius: '24px',
                            background: 'rgba(97,218,251,0.09)',
                            border: '1px solid rgba(97,218,251,0.22)',
                            boxShadow: '0 0 60px rgba(97,218,251,0.15)',
                          },
                          children: [
                            {
                              type: 'img',
                              props: {
                                src: logoBig,
                                width: 60,
                                height: 60,
                                style: { display: 'flex' },
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },

                /* "ReactToolkit" under the icon */
                {
                  type: 'div',
                  props: {
                    style: {
                      fontSize: '16px',
                      fontWeight: 700,
                      color: 'rgba(241,245,249,0.35)',
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                    },
                    children: 'ReactToolkit',
                  },
                },

              ],
            },
          },

        ],
      },
    },
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: 'Geist', data: fontBold,    weight: 700, style: 'normal' },
        { name: 'Geist', data: fontRegular, weight: 400, style: 'normal' },
      ],
    }
  );

  const png = await sharp(Buffer.from(svg)).png().toBuffer();

  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};
