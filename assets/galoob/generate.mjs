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
const PALETTE = {
  darkTop: '#1c2433',
  darkBottom: '#080c12',
  lightTop: '#7d8ba1',
  lightBottom: '#3a4557',
  frameLight: '#a9b7cb',
  frameDark: '#2b3545',
  socket: '#05080d',
};
const ACCENTS = {
  cyan: { main: '#43d9ff', light: '#c9f4ff', dim: '#1b6f8a' },
  rouge: { main: '#ff5a3c', light: '#ffd2c6', dim: '#8a2a1b' },
  bleu: { main: '#6f9dff', light: '#d6e3ff', dim: '#2c4680' },
  ambre: { main: '#ffb547', light: '#ffe8c4', dim: '#8a5a17' },
};

// ---------- Géométrie ----------
// Pyramide vue de face : sommet, coin gauche, pointe basse, coin droit. L'arête centrale sépare deux faces.
const APEX = [256, 34];
const LEFT = [62, 322];
const BOTTOM = [256, 452];
const RIGHT = [450, 322];
const CENTROID = [256, 282];
const EYE = { x: 256, y: 276, r: 56 };
const BROW = { y: 196, dx: 48, len: 66, w: 15 };

function inset(p, k) {
  return [CENTROID[0] + (p[0] - CENTROID[0]) * k, CENTROID[1] + (p[1] - CENTROID[1]) * k];
}
const tri = (pts) => `M${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L')} Z`;

/**
 * Expressions. brows : [angle gauche, angle droit] en degrés (positif = sens horaire), lift : décalage vertical.
 * lid : ouverture de l'œil ; gaze : direction du regard ; accent : couleur.
 */
const EXPRESSIONS = {
  neutre: { label: 'Neutre', brows: [0, 0], lift: [0, 0], lid: 'open', gaze: [0, 0], pupil: 20, accent: 'cyan' },
  content: { label: 'Content', brows: [-12, 12], lift: [-14, -14], lid: 'wide', gaze: [0, -3], pupil: 23, accent: 'cyan' },
  satisfait: { label: 'Satisfait', brows: [-10, 10], lift: [-14, -14], lid: 'closedHappy', gaze: [0, 0], pupil: 20, accent: 'cyan' },
  triste: { label: 'Triste', brows: [-20, 20], lift: [4, 4], lid: 'sad', gaze: [0, 12], pupil: 19, accent: 'bleu' },
  alerte: { label: 'Alerte', brows: [22, -22], lift: [8, 8], lid: 'wide', gaze: [0, 0], pupil: 13, accent: 'rouge' },
  perplexe: { label: 'Perplexe', brows: [-14, 6], lift: [-16, 6], lid: 'open', gaze: [16, -6], pupil: 18, accent: 'ambre' },
  analyse: { label: 'Analyse', brows: [4, -4], lift: [2, 2], lid: 'focus', gaze: [10, -10], pupil: 16, accent: 'cyan', scan: true },
};

function eyeAperture(lid) {
  const { x, y } = EYE;
  // Lentille : extrémités gauche/droite + points de contrôle des paupières haute et basse.
  const shapes = {
    open: { ey: y, top: y - 160, bottom: y + 160 },
    wide: { ey: y, top: y - 170, bottom: y + 170 },
    happy: { ey: y + 26, top: y - 150, bottom: y - 26 },
    sad: { ey: y + 6, top: y - 18, bottom: y + 150 },
    focus: { ey: y, top: y - 96, bottom: y + 96 },
  };
  const s = shapes[lid] ?? shapes.open;
  const w = EYE.r + 12;
  return {
    path: `M${x - w},${s.ey} Q${x},${s.top} ${x + w},${s.ey} Q${x},${s.bottom} ${x - w},${s.ey} Z`,
    top: `M${x - w},${s.ey} Q${x},${s.top} ${x + w},${s.ey}`,
    bottom: `M${x - w},${s.ey} Q${x},${s.bottom} ${x + w},${s.ey}`,
    showTop: s.top > y - 140,
    showBottom: s.bottom < y + 140,
  };
}

function brow(side, angle, lift, color) {
  const cx = EYE.x + (side === 'left' ? -BROW.dx : BROW.dx);
  const cy = BROW.y + lift;
  const half = BROW.len / 2;
  // Sourcil légèrement biseauté (plus épais côté intérieur) pour plus de caractère.
  const inner = side === 'left' ? 1 : -1;
  const x0 = cx - half;
  const x1 = cx + half;
  const thickL = side === 'left' ? BROW.w * 0.75 : BROW.w;
  const thickR = side === 'left' ? BROW.w : BROW.w * 0.75;
  void inner;
  const d = `M${x0},${cy - thickL / 2} L${x1},${cy - thickR / 2} L${x1},${cy + thickR / 2} L${x0},${cy + thickL / 2} Z`;
  return `<path d="${d}" fill="${color}" stroke="${color}" stroke-width="5" stroke-linejoin="round" transform="rotate(${angle} ${cx} ${cy})" filter="url(#glow)"/>`;
}

export function galoobSvg(name, { size = 512 } = {}) {
  const e = EXPRESSIONS[name];
  const a = ACCENTS[e.accent];
  const outer = [APEX, LEFT, BOTTOM, RIGHT];
  const leftFace = [APEX, LEFT, BOTTOM];
  const rightFace = [APEX, BOTTOM, RIGHT];
  const ap = eyeAperture(e.lid);
  const [gx, gy] = e.gaze;

  // Petits repères lumineux près des trois coins inférieurs.
  const marks = [LEFT, BOTTOM, RIGHT]
    .map((p) => inset(p, 0.8))
    .map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${a.main}" opacity="0.85" filter="url(#glow)"/>`)
    .join('');

  let eye;
  if (e.lid === 'closedHappy') {
    eye = `
      <path d="M${EYE.x - 34},${EYE.y + 14} L${EYE.x},${EYE.y - 18} L${EYE.x + 34},${EYE.y + 14}" fill="none" stroke="${a.main}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow)"/>`;
  } else {
    const scan = e.scan
      ? `<circle cx="${EYE.x}" cy="${EYE.y}" r="${EYE.r - 8}" fill="none" stroke="${a.light}" stroke-width="2.5" stroke-dasharray="10 8" opacity="0.7"/>
         <path d="M${EYE.x - EYE.r},${EYE.y - 6} H${EYE.x + EYE.r}" stroke="${a.light}" stroke-width="2" opacity="0.5"/>`
      : '';
    eye = `
      <g clip-path="url(#aperture-${name})">
        <circle cx="${EYE.x}" cy="${EYE.y}" r="${EYE.r}" fill="url(#iris-${name})"/>
        <circle cx="${EYE.x + gx * 0.5}" cy="${EYE.y + gy * 0.5}" r="${EYE.r * 0.66}" fill="none" stroke="${a.light}" stroke-width="2" opacity="0.45"/>
        ${scan}
        <circle cx="${EYE.x + gx}" cy="${EYE.y + gy}" r="${e.pupil}" fill="${PALETTE.socket}"/>
        <circle cx="${EYE.x + gx}" cy="${EYE.y + gy}" r="${e.pupil + 5}" fill="none" stroke="${a.main}" stroke-width="3" opacity="0.9"/>
        <ellipse cx="${EYE.x - 20 + gx * 0.4}" cy="${EYE.y - 24 + gy * 0.4}" rx="11" ry="7" fill="#ffffff" opacity="0.85" transform="rotate(-30 ${EYE.x - 20} ${EYE.y - 24})"/>
      </g>
      ${ap.showTop ? `<path d="${ap.top}" fill="none" stroke="${a.main}" stroke-width="5" stroke-linecap="round" filter="url(#glow)"/>` : ''}
      ${ap.showBottom ? `<path d="${ap.bottom}" fill="none" stroke="${a.main}" stroke-width="5" stroke-linecap="round" filter="url(#glow)"/>` : ''}`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <title>Galoob — ${e.label}</title>
  <defs>
    <linearGradient id="darkFace" x1="0" y1="0" x2="0.6" y2="1">
      <stop offset="0" stop-color="${PALETTE.darkTop}"/><stop offset="1" stop-color="${PALETTE.darkBottom}"/>
    </linearGradient>
    <linearGradient id="lightFace" x1="1" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="${PALETTE.lightTop}"/><stop offset="1" stop-color="${PALETTE.lightBottom}"/>
    </linearGradient>
    <linearGradient id="frame" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${PALETTE.frameLight}"/><stop offset="0.55" stop-color="${PALETTE.frameDark}"/><stop offset="1" stop-color="#151b25"/>
    </linearGradient>
    <radialGradient id="iris-${name}" cx="0.5" cy="0.5" r="0.5" fx="${0.5 + gx / 260}" fy="${0.5 + gy / 260}">
      <stop offset="0" stop-color="${a.light}"/><stop offset="0.45" stop-color="${a.main}"/><stop offset="1" stop-color="${a.dim}"/>
    </radialGradient>
    <radialGradient id="aura" cx="0.5" cy="0.62" r="0.5">
      <stop offset="0" stop-color="${a.main}" stop-opacity="0.22"/><stop offset="1" stop-color="${a.main}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="scan" width="6" height="6" patternUnits="userSpaceOnUse">
      <rect width="6" height="1.4" fill="${a.main}" opacity="0.07"/>
    </pattern>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="4" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#000" flood-opacity="0.45"/>
    </filter>
    <clipPath id="face-clip-${name}"><path d="${tri(outer)}"/></clipPath>
    <clipPath id="aperture-${name}"><path d="${ap.path}"/></clipPath>
  </defs>

  <!-- Coque : deux faces de la pyramide -->
  <path d="${tri(outer)}" fill="#0b1018" stroke="url(#frame)" stroke-width="22" stroke-linejoin="round" filter="url(#shadow)"/>
  <path d="${tri(leftFace)}" fill="url(#darkFace)"/>
  <path d="${tri(rightFace)}" fill="url(#lightFace)"/>
  <g clip-path="url(#face-clip-${name})">
    <rect width="512" height="512" fill="url(#aura)"/>
    <rect width="512" height="512" fill="url(#scan)"/>
  </g>
  <path d="${tri(outer)}" fill="none" stroke="${a.main}" stroke-width="2.5" stroke-linejoin="round" opacity="0.8" filter="url(#glow)"/>

  <!-- Arête centrale lumineuse -->
  <path d="M${APEX[0]},${APEX[1] + 8} V${EYE.y - EYE.r - 12} M${BOTTOM[0]},${EYE.y + EYE.r + 12} V${BOTTOM[1] - 8}" stroke="${a.main}" stroke-width="3" opacity="0.9" filter="url(#glow)"/>
  ${marks}

  <!-- Sourcils -->
  ${brow('left', e.brows[0], e.lift[0], a.main)}
  ${brow('right', e.brows[1], e.lift[1], a.main)}

  <!-- Œil -->
  <circle cx="${EYE.x}" cy="${EYE.y}" r="${EYE.r + 12}" fill="${PALETTE.socket}" stroke="${a.light}" stroke-width="5" filter="url(#glow)"/>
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
    }
    await render(page, galoobSvg('neutre', { size: 1024 }), 1024, join(OUT, 'galoob-icone-1024.png'));

    // Avatar Discord : Discord affiche les avatars en cercle, la pyramide est donc placée dans un disque.
    const avatar = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
      <defs>
        <radialGradient id="bg" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stop-color="#1d2738"/><stop offset="1" stop-color="#090d14"/>
        </radialGradient>
      </defs>
      <circle cx="512" cy="512" r="512" fill="url(#bg)"/>
      <circle cx="512" cy="512" r="488" fill="none" stroke="#43d9ff" stroke-opacity="0.35" stroke-width="6"/>
      <svg x="132" y="118" width="760" height="760" viewBox="0 0 512 512">${galoobSvg('neutre').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</svg>
    </svg>`;
    await writeFile(join(OUT, 'galoob-avatar-discord.svg'), avatar);
    await render(page, avatar, 1024, join(OUT, 'galoob-avatar-discord.png'));

    const cells = Object.entries(EXPRESSIONS)
      .map(
        ([n, e]) => `<figure style="margin:0;text-align:center">
          ${galoobSvg(n, { size: 220 })}
          <figcaption style="font:600 20px system-ui,sans-serif;color:#cfd8e6;margin-top:6px">${e.label}</figcaption>
        </figure>`,
      )
      .join('');
    const sheet = `<html><body style="margin:0;background:#1a1f29">
      <div id="sheet" style="display:grid;grid-template-columns:repeat(4,240px);gap:22px;padding:28px;background:#1a1f29;width:max-content">${cells}</div>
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
