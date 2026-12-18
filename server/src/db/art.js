// Deterministic SVG product illustrations for the demo catalog.
// No network or stock photos needed: every seeded product gets its own artwork,
// drawn from its category motif + a seeded random variation.

function rng(seedText) {
  let h = 2166136261;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

const PALETTES = {
  kantha:  { bg: ['#F3E6E9', '#EAF0F7', '#F6EFE1'], ink: ['#9B2242', '#1C2340', '#2F6B3F'], thread: ['#E8B321', '#D7263D', '#1C2340'] },
  jamdani: { bg: ['#EDEBF6', '#E6F1EC', '#F7ECEC'], ink: ['#3B2F7A', '#1F5D4C', '#8C1C3B'], thread: ['#E8B321', '#F2F0EA', '#C9A227'] },
  pottery: { bg: ['#F1E7DD', '#E9EFE6', '#EFE9E2'], ink: ['#A4532A', '#8A4424', '#B96A3C'], thread: ['#2A1A12', '#F3E3C8', '#1C2340'] },
  jute:    { bg: ['#EEF1E6', '#F4EEDF', '#E7EEF0'], ink: ['#B08A4E', '#A07D43', '#C09A5B'], thread: ['#5E4521', '#2F6B3F', '#D7263D'] },
  brass:   { bg: ['#E9ECF2', '#EEF0EA', '#F1ECE6'], ink: ['#C9952B', '#B7842A', '#D3A441'], thread: ['#7A5512', '#F6E2A8', '#5C3F0B'] },
  wood:    { bg: ['#ECEFE7', '#F0EAE2', '#E6ECEF'], ink: ['#7A4E2D', '#8B5E34', '#6B4226'], thread: ['#3E2716', '#D9B88F', '#2F6B3F'] },
  jewelry: { bg: ['#EEE9F3', '#E8F0EE', '#F4ECE8'], ink: ['#C9952B', '#9AA3B0', '#B7842A'], thread: ['#D7263D', '#1F5D4C', '#3B2F7A'] },
  pantry:  { bg: ['#F2EEDD', '#E7EFE5', '#EFE8E1'], ink: ['#D9961E', '#2F6B3F', '#8C1C3B'], thread: ['#1C2340', '#F6F2E6', '#5E4521'] },
  pati:    { bg: ['#E8F0EC', '#F1EEE2', '#E9EEF2'], ink: ['#B99A5E', '#A88B52', '#C4A76B'], thread: ['#3E7C6B', '#9B2242', '#1C2340'] },
  rickshaw:{ bg: ['#FCEFF4', '#EEF4FB', '#FFF4E0'], ink: ['#C2185B', '#1565C0', '#2E7D32'], thread: ['#FFC107', '#00ACC1', '#FFFFFF'] },
  leather: { bg: ['#F1EAE3', '#ECEEF0', '#EFEDE6'], ink: ['#8D5A3B', '#6D4128', '#A0683F'], thread: ['#F3D9B1', '#2A1A12', '#E8B321'] },
  weave:   { bg: ['#EFEAF5', '#F5ECE8', '#E9EEF0'], ink: ['#2A1A12', '#5B3A8C', '#8C1C3B'], thread: ['#E8B321', '#D7263D', '#FFFFFF'] },
};

const shadow = (cx = 300, cy = 520, rx = 170) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="18" fill="#1C2340" opacity="0.08"/>`;

const motifs = {
  kantha(r, c) {
    const stitches = [0, 1, 2, 3].map((i) => {
      const inset = 120 + i * 34;
      return `<rect x="${inset}" y="${inset - 30}" width="${600 - inset * 2}" height="${600 - inset * 2}" rx="6" fill="none"
        stroke="${i % 2 ? c.thread : c.ink}" stroke-width="5" stroke-dasharray="14 10" stroke-linecap="round"/>`;
    }).join('');
    const petals = Array.from({ length: 8 }, (_, i) =>
      `<ellipse cx="300" cy="226" rx="16" ry="44" fill="${c.thread}" opacity="0.9" transform="rotate(${i * 45} 300 270)"/>`).join('');
    return `${shadow(300, 540, 200)}
      <rect x="90" y="60" width="420" height="450" rx="10" fill="#FFFDF8" transform="rotate(${(r() * 6 - 3).toFixed(1)} 300 285)"/>
      <g transform="rotate(${(r() * 6 - 3).toFixed(1)} 300 285)">${stitches}${petals}
      <circle cx="300" cy="270" r="22" fill="${c.ink}"/></g>`;
  },
  jamdani(r, c) {
    const layers = [0, 1, 2].map((i) => {
      const y = 170 + i * 90;
      const butas = Array.from({ length: 6 }, (_, k) =>
        `<path d="M${150 + k * 60} ${y + 40} l10 -12 l10 12 l-10 12z" fill="${c.thread}" opacity="0.85"/>`).join('');
      return `<rect x="110" y="${y}" width="380" height="80" rx="8" fill="${i === 1 ? c.ink : pick(r, [c.ink, '#FFFFFF'])}" opacity="${i === 1 ? 1 : 0.92}"/>
        <rect x="110" y="${y + 62}" width="380" height="12" fill="${c.thread}"/>${butas}`;
    }).join('');
    return `${shadow(300, 470, 210)}${layers}`;
  },
  pottery(r, c) {
    const w = 120 + r() * 60;
    const neck = 46 + r() * 20;
    const body = `M${300 - neck} 150 C${300 - neck} 200 ${300 - w - 40} 230 ${300 - w - 20} 340
      C${300 - w} 450 ${300 - 70} 490 300 490 C${300 + 70} 490 ${300 + w} 450 ${300 + w + 20} 340
      C${300 + w + 40} 230 ${300 + neck} 200 ${300 + neck} 150 Z`;
    const bands = [300, 330, 360].map((y, i) =>
      `<path d="M${300 - w - 10} ${y} Q300 ${y + 18} ${300 + w + 10} ${y}" stroke="${c.thread}" stroke-width="${i === 1 ? 8 : 3}" fill="none" opacity="0.8"/>`).join('');
    const dots = Array.from({ length: 7 }, (_, i) => `<circle cx="${210 + i * 30}" cy="${262 + (i % 2) * 10}" r="5" fill="${c.thread}" opacity="0.7"/>`).join('');
    return `${shadow(300, 500, 150)}<path d="${body}" fill="${c.ink}"/>
      <rect x="${300 - neck - 10}" y="132" width="${(neck + 10) * 2}" height="26" rx="13" fill="${c.ink}"/>
      <ellipse cx="300" cy="134" rx="${neck}" ry="8" fill="#2A1A12" opacity="0.45"/>${bands}${dots}`;
  },
  jute(r, c) {
    const weave = [];
    for (let y = 250; y < 470; y += 22) weave.push(`<path d="M150 ${y} L450 ${y}" stroke="${c.thread}" stroke-width="3" opacity="0.35"/>`);
    for (let x = 160; x < 450; x += 22) weave.push(`<path d="M${x} 240 L${x + (x - 300) * 0.12} 480" stroke="#FFFFFF" stroke-width="3" opacity="0.25"/>`);
    const handle = r() > 0.4
      ? `<path d="M210 240 C210 120 390 120 390 240" stroke="${c.thread}" stroke-width="16" fill="none" stroke-linecap="round"/>`
      : `<path d="M240 240 C240 170 360 170 360 240" stroke="${c.thread}" stroke-width="12" fill="none"/>`;
    return `${shadow(300, 492, 170)}${handle}
      <path d="M130 240 L470 240 L440 480 Q300 500 160 480 Z" fill="${c.ink}"/>${weave.join('')}
      <rect x="130" y="232" width="340" height="18" rx="9" fill="${c.thread}" opacity="0.8"/>`;
  },
  brass(r, c) {
    const rings = [190, 160, 120, 70].map((rad, i) =>
      `<circle cx="300" cy="290" r="${rad}" fill="${i % 2 ? c.thread : c.ink}" opacity="${i % 2 ? 0.35 : 1}"/>`).join('');
    const engr = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return `<circle cx="${(300 + Math.cos(a) * 140).toFixed(1)}" cy="${(290 + Math.sin(a) * 140).toFixed(1)}" r="5" fill="${c.thread}" opacity="0.8"/>`;
    }).join('');
    const shine = `<path d="M180 200 A170 170 0 0 1 300 120" stroke="#FFFFFF" stroke-width="10" fill="none" opacity="0.45" stroke-linecap="round"/>`;
    return `${shadow(300, 500, 170)}${rings}${engr}${shine}<circle cx="300" cy="290" r="${18 + r() * 14}" fill="${c.thread}"/>`;
  },
  wood(r, c) {
    const grain = Array.from({ length: 8 }, (_, i) =>
      `<path d="M150 ${250 + i * 28} q75 ${r() * 20 - 10} 150 0 t150 0" stroke="${c.thread}" stroke-width="2.5" fill="none" opacity="0.35"/>`).join('');
    const carve = Array.from({ length: 5 }, (_, i) => `<circle cx="${200 + i * 50}" cy="200" r="12" fill="none" stroke="${c.thread}" stroke-width="4" opacity="0.7"/>`).join('');
    return `${shadow(300, 500, 180)}
      <rect x="140" y="230" width="320" height="250" rx="14" fill="${c.ink}"/>${grain}
      <path d="M120 230 L300 150 L480 230 Z" fill="${c.ink}" opacity="0.85"/>
      <rect x="120" y="170" width="360" height="66" rx="12" fill="${c.ink}"/>${carve}
      <rect x="275" y="300" width="50" height="34" rx="6" fill="${c.thread}" opacity="0.8"/>`;
  },
  jewelry(r, c) {
    const beads = Array.from({ length: 15 }, (_, i) => {
      const a = Math.PI * (0.12 + (i / 14) * 0.76);
      const x = 300 - Math.cos(a) * 170;
      const y = 140 + Math.sin(a) * 210;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i % 3 === 1 ? 15 : 11}" fill="${i % 3 === 1 ? c.thread : c.ink}"/>`;
    }).join('');
    return `${shadow(300, 520, 120)}
      <path d="M140 180 Q300 470 460 180" stroke="${c.ink}" stroke-width="4" fill="none" opacity="0.6"/>${beads}
      <path d="M300 360 l40 50 l-40 70 l-40 -70 z" fill="${c.ink}"/><circle cx="300" cy="420" r="16" fill="${c.thread}"/>`;
  },
  pantry(r, c) {
    const leaf = `<path d="M400 160 C470 140 500 200 470 250 C430 240 400 210 400 160Z" fill="#2F6B3F" opacity="0.9"/>`;
    return `${shadow(300, 500, 140)}${r() > 0.5 ? leaf : ''}
      <rect x="190" y="200" width="220" height="290" rx="36" fill="${c.ink}"/>
      <rect x="205" y="215" width="40" height="230" rx="20" fill="#FFFFFF" opacity="0.18"/>
      <rect x="180" y="160" width="240" height="56" rx="14" fill="${c.thread}"/>
      <rect x="210" y="300" width="180" height="90" rx="10" fill="#FFFDF5"/>
      <path d="M235 345 h130" stroke="${c.ink}" stroke-width="8" stroke-linecap="round"/>
      <path d="M255 365 h90" stroke="${c.ink}" stroke-width="5" stroke-linecap="round" opacity="0.6"/>`;
  },
};

Object.assign(motifs, {
  pati(r, c) {
    // diagonal cane weave in a framed mat
    const cells = [];
    for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
      const on = (x + y) % 2 === 0;
      cells.push(`<rect x="${120 + x * 40}" y="${110 + y * 40}" width="40" height="40" fill="${on ? c.ink : '#E9D9B0'}" opacity="${on ? 0.95 : 1}"/>`);
    }
    const diamond = `<path d="M300 190 L380 290 L300 390 L220 290Z" fill="none" stroke="${c.thread}" stroke-width="14"/>`;
    return `${shadow(300, 520, 200)}<g transform="rotate(${(r() * 4 - 2).toFixed(1)} 300 290)">
      <rect x="110" y="100" width="380" height="380" rx="8" fill="${c.thread}"/>${cells.join('')}${diamond}
      <rect x="110" y="100" width="380" height="380" rx="8" fill="none" stroke="${c.thread}" stroke-width="12"/></g>`;
  },
  rickshaw(r, c) {
    const petals = Array.from({ length: 10 }, (_, i) =>
      `<ellipse cx="300" cy="215" rx="20" ry="58" fill="${i % 2 ? c.thread : '#FF7043'}" transform="rotate(${i * 36} 300 280)"/>`).join('');
    const dots = Array.from({ length: 16 }, (_, i) => `<circle cx="${132 + i * 22.4}" cy="128" r="6" fill="${c.thread}"/><circle cx="${132 + i * 22.4}" cy="452" r="6" fill="${c.thread}"/>`).join('');
    return `${shadow(300, 515, 200)}
      <rect x="110" y="100" width="380" height="380" rx="22" fill="${c.ink}"/>
      <rect x="140" y="150" width="320" height="280" rx="16" fill="#FFF8E7"/>
      ${dots}${petals}<circle cx="300" cy="280" r="34" fill="${c.ink}"/><circle cx="300" cy="280" r="14" fill="${c.thread}"/>
      <path d="M150 410 Q225 370 300 410 T450 410" stroke="#00897B" stroke-width="10" fill="none"/>`;
  },
  leather(r, c) {
    const bag = r() > 0.5;
    const stitch = (d) => `<path d="${d}" fill="none" stroke="${c.thread}" stroke-width="4" stroke-dasharray="10 8" stroke-linecap="round"/>`;
    return bag
      ? `${shadow(300, 505, 180)}<path d="M220 220 C220 140 380 140 380 220" stroke="${c.ink}" stroke-width="18" fill="none"/>
        <rect x="140" y="210" width="320" height="280" rx="34" fill="${c.ink}"/>${stitch('M165 240 H435 V465 H165 Z')}
        <path d="M140 300 H460" stroke="#2A1A12" stroke-width="4" opacity="0.4"/><rect x="280" y="285" width="40" height="34" rx="6" fill="#E8B321"/>`
      : `${shadow(300, 470, 170)}<rect x="130" y="180" width="340" height="260" rx="26" fill="${c.ink}"/>
        ${stitch('M152 202 H448 V418 H152 Z')}<path d="M300 180 V440" stroke="#2A1A12" stroke-width="5" opacity="0.35"/>
        <rect x="330" y="270" width="100" height="70" rx="12" fill="${c.ink}" stroke="#2A1A12" stroke-opacity="0.35" stroke-width="4"/>`;
  },
  weave(r, c) {
    const rows = [];
    for (let i = 0; i < 7; i++) {
      const y = 110 + i * 54;
      const col = [c.ink, c.thread, '#D7263D', c.ink, '#FFFFFF', c.thread, c.ink][i];
      rows.push(`<rect x="130" y="${y}" width="340" height="54" fill="${col}"/>`);
      if (i % 2 === 1) for (let k = 0; k < 7; k++) rows.push(`<path d="M${154 + k * 48} ${y + 27} l18 -20 l18 20 l-18 20z" fill="${i === 3 ? '#E8B321' : '#2A1A12'}"/>`);
    }
    const fringe = Array.from({ length: 18 }, (_, k) => `<path d="M${138 + k * 19} 488 v30" stroke="${c.ink}" stroke-width="4"/>`).join('');
    return `${shadow(300, 530, 190)}${rows.join('')}${fringe}`;
  },
});

export function productArt(motif, seedText) {
  const r = rng(seedText);
  const pal = PALETTES[motif];
  const colors = { bg: pick(r, pal.bg), ink: pick(r, pal.ink), thread: pick(r, pal.thread) };
  if (colors.thread === colors.ink) colors.thread = pal.thread[(pal.thread.indexOf(colors.thread) + 1) % pal.thread.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">
  <rect width="600" height="600" fill="${colors.bg}"/>
  ${motifs[motif](r, colors)}
</svg>`;
}
