/**
 * Générateur de la mascotte Galoob (SVG vectoriel + PNG).
 * Une seule base (triangle) ; chaque expression ne change que l'œil, les sourcils et la couleur d'accent.
 *
 * Usage : node assets/galoob/generate.mjs
 * Produit dans assets/galoob/ : galoob-<expression>.svg / .png (512 px), galoob-icone-1024.png, planche.png
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = dirname(fileURLToPath(import.meta.url));

// ---------- Palette (modifiable) ----------
// Style ONI : face gauche noire, face droite blanche. Le contour (halo blanc + trait noir) garde
// Galoob lisible sur fond sombre comme sur fond clair.
const BLACK = '#0a0a0a';
const WHITE = '#f4f4f2';
const HALO = '#ffffff';

// ---------- Géométrie ----------
// Pyramide vue de face : sommet, coin gauche, pointe basse, coin droit. L'arête centrale sépare deux faces.
const APEX = [256, 34];
const LEFT = [62, 322];
const BOTTOM = [256, 452];
const RIGHT = [450, 322];
const EYE = { x: 256, y: 276, r: 58 };
const BROW = { y: 192, dx: 50, len: 68, w: 17 };

const poly = (pts) => `M${pts.map((p) => p.join(',')).join(' L')} Z`;

/**
 * Expressions. brows : [angle gauche, angle droit] en degrés (positif = sens horaire), lift : décalage vertical.
 * lid : ouverture de l'œil ; gaze : direction du regard ; pupil : rayon du centre noir.
 */
const EXPRESSIONS = {
  neutre: { label: 'Neutre', brows: [0, 0], lift: [0, 0], lid: 'open', gaze: [0, 0], pupil: 36 },
  content: { label: 'Content', brows: [-12, 12], lift: [-14, -14], lid: 'open', gaze: [0, -4], pupil: 39 },
  satisfait: { label: 'Satisfait', brows: [-10, 10], lift: [-16, -16], lid: 'closedHappy', gaze: [0, 0], pupil: 36 },
  triste: { label: 'Triste', brows: [-20, 20], lift: [6, 6], lid: 'sad', gaze: [0, 10], pupil: 34 },
  alerte: { label: 'Alerte', brows: [24, -24], lift: [10, 10], lid: 'open', gaze: [0, 0], pupil: 22 },
  perplexe: { label: 'Perplexe', brows: [-14, 6], lift: [-18, 8], lid: 'open', gaze: [12, -6], pupil: 32 },
  mechant: { label: 'Méchant', brows: [32, -32], lift: [16, 16], lid: 'glare', gaze: [0, 8], pupil: 26 },
  malicieux: { label: 'Malicieux', brows: [-18, -16], lift: [-22, 8], lid: 'sly', gaze: [-16, 4], pupil: 27 },
  analyse: { label: 'Analyse', brows: [4, -4], lift: [2, 2], lid: 'focus', gaze: [10, -8], pupil: 28, scan: true },
};

function eyeAperture(lid) {
  const { x, y } = EYE;
  const shapes = {
    open: { ey: y, top: y - 170, bottom: y + 170 },
    sad: { ey: y + 8, top: y - 16, bottom: y + 160 },
    focus: { ey: y, top: y - 100, bottom: y + 100 },
    // Regard noir : paupière haute basse et presque plate.
    glare: { ey: y + 2, top: y - 2, bottom: y + 150 },
    // Œil plissé en coin, l'air de préparer un mauvais coup.
    sly: { ey: y + 8, top: y - 34, bottom: y + 84 },
  };
  const sh = shapes[lid] ?? shapes.open;
  const w = EYE.r + 10;
  return {
    path: `M${x - w},${sh.ey} Q${x},${sh.top} ${x + w},${sh.ey} Q${x},${sh.bottom} ${x - w},${sh.ey} Z`,
    top: `M${x - w + 6},${sh.ey} Q${x},${sh.top} ${x + w - 6},${sh.ey}`,
    bottom: `M${x - w + 6},${sh.ey} Q${x},${sh.bottom} ${x + w - 6},${sh.ey}`,
    showTop: sh.top > y - 150,
    showBottom: sh.bottom < y + 150,
  };
}

/** Trait lisible sur les deux faces : halo blanc large + trait noir fin. */
function outlined(d, width, extra = '') {
  return `<path d="${d}" fill="none" stroke="${HALO}" stroke-width="${width + 8}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>
  <path d="${d}" fill="none" stroke="${BLACK}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
}

function brow(side, angle, lift) {
  const cx = EYE.x + (side === 'left' ? -BROW.dx : BROW.dx);
  const cy = BROW.y + lift;
  const half = BROW.len / 2;
  // Plus épais côté intérieur pour donner du caractère ; couleur inverse de la face.
  const tIn = BROW.w;
  const tOut = BROW.w * 0.7;
  const [tl, tr] = side === 'left' ? [tOut, tIn] : [tIn, tOut];
  const x0 = cx - half;
  const x1 = cx + half;
  const d = `M${x0},${cy - tl / 2} L${x1},${cy - tr / 2} L${x1},${cy + tr / 2} L${x0},${cy + tl / 2} Z`;
  const color = side === 'left' ? WHITE : BLACK;
  return `<path d="${d}" fill="${color}" stroke="${color}" stroke-width="5" stroke-linejoin="round" transform="rotate(${angle} ${cx} ${cy})"/>`;
}

export function galoobSvg(name, { size = 512 } = {}) {
  const e = EXPRESSIONS[name];
  const outer = [APEX, LEFT, BOTTOM, RIGHT];
  const ap = eyeAperture(e.lid);
  const [gx, gy] = e.gaze;
  const { x, y, r } = EYE;

  let eye;
  if (e.lid === 'closedHappy') {
    eye = outlined(`M${x - 36},${y + 14} L${x},${y - 20} L${x + 36},${y + 14}`, 13);
  } else {
    const scan = e.scan
      ? `<circle cx="${x}" cy="${y}" r="${r + 20}" fill="none" stroke="${HALO}" stroke-width="9" stroke-dasharray="14 10"/>
         <circle cx="${x}" cy="${y}" r="${r + 20}" fill="none" stroke="${BLACK}" stroke-width="4" stroke-dasharray="14 10"/>`
      : '';
    eye = `
      ${scan}
      <g clip-path="url(#aperture-${name})">
        <circle cx="${x}" cy="${y}" r="${r}" fill="${WHITE}" stroke="${BLACK}" stroke-width="7"/>
        <circle cx="${x + gx}" cy="${y + gy}" r="${e.pupil}" fill="${BLACK}"/>
        <circle cx="${x + gx - e.pupil * 0.35}" cy="${y + gy - e.pupil * 0.4}" r="${Math.max(4, e.pupil * 0.16)}" fill="${WHITE}"/>
      </g>
      ${ap.showTop ? outlined(ap.top, 6) : ''}
      ${ap.showBottom ? outlined(ap.bottom, 6) : ''}`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <title>Galoob — ${e.label}</title>
  <defs>
    <clipPath id="aperture-${name}"><path d="${ap.path}"/></clipPath>
  </defs>

  <!-- Contour : halo blanc puis trait noir (lisible en thème sombre et clair) -->
  <path d="${poly(outer)}" fill="${BLACK}" stroke="${HALO}" stroke-width="22" stroke-linejoin="round"/>
  <path d="${poly(outer)}" fill="${BLACK}" stroke="${BLACK}" stroke-width="8" stroke-linejoin="round"/>

  <!-- Faces : noire à gauche, blanche à droite -->
  <path d="${poly([APEX, BOTTOM, RIGHT])}" fill="${WHITE}"/>

  <!-- Sourcils (couleur inverse de leur face) -->
  ${brow('left', e.brows[0], e.lift[0])}
  ${brow('right', e.brows[1], e.lift[1])}

  <!-- Œil -->
  ${eye}
</svg>`;
}

async function render(page, svg, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
  await page.locator('body > svg').screenshot({ path: file, omitBackground: true });
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  try {
    for (const name of Object.keys(EXPRESSIONS)) {
      const svg = galoobSvg(name);
      await writeFile(join(OUT, `galoob-${name}.svg`), svg);
      await render(page, svg, 512, join(OUT, `galoob-${name}.png`));
      await render(page, galoobSvg(name, { size: 1024 }), 1024, join(OUT, `galoob-${name}-1024.png`));
    }
    await render(page, galoobSvg('neutre', { size: 1024 }), 1024, join(OUT, 'galoob-icone-1024.png'));

    // Avatar Discord, sans fond : la pyramide est réduite et centrée pour qu'aucune pointe
    // ne soit coupée par le cercle dans lequel Discord affiche les avatars.
    const inner = galoobSvg('neutre').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    const avatar = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
      <svg x="82" y="58" width="860" height="860" viewBox="0 0 512 512">${inner}</svg>
    </svg>`;
    await writeFile(join(OUT, 'galoob-avatar-discord.svg'), avatar);
    await render(page, avatar, 1024, join(OUT, 'galoob-avatar-discord.png'));

    const cells = Object.entries(EXPRESSIONS)
      .map(
        ([n, e]) => `<figure style="margin:0;text-align:center">
          ${galoobSvg(n, { size: 220 })}
          <figcaption style="font:600 20px system-ui,sans-serif;color:#ffffff;margin-top:6px">${e.label}</figcaption>
        </figure>`,
      )
      .join('');
    const sheet = `<html><body style="margin:0;background:#5c5c5c">
      <div id="sheet" style="display:grid;grid-template-columns:repeat(4,240px);gap:22px;padding:28px;background:#5c5c5c;width:max-content">${cells}</div>
      </body></html>`;
    await page.setViewportSize({ width: 1200, height: 700 });
    await page.setContent(sheet);
    await page.locator('#sheet').screenshot({ path: join(OUT, 'planche.png') });
  } finally {
    await browser.close();
  }
  console.log(`Expressions générées : ${Object.keys(EXPRESSIONS).join(', ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
