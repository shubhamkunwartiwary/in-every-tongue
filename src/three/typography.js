// Canvas typography for petals, leaves, stem and floating phrases.
import * as THREE from 'three';
import { LANGUAGES } from '../data/languages.js';

export function mulberry32(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const FALLBACKS =
  "'Noto Serif', 'Segoe UI', 'Nirmala UI', 'Malgun Gothic', 'Yu Gothic', " +
  "'Microsoft YaHei', 'Geeza Pro', Tahoma, sans-serif";

export function fontFor(entry, { weight = 500, italic = false, px = 48 } = {}) {
  const script = entry?.script ?? 'latin';
  let families;

  if (script === 'latin' || script === 'cyrillic') {
    families =
      "'Cormorant Garamond', 'Iowan Old Style', Georgia, 'Times New Roman', serif, " +
      FALLBACKS;
  } else {
    const scriptFonts = {
      arabic: "'Geeza Pro', Tahoma, 'Noto Naskh Arabic', 'Segoe UI', ",
      hebrew: "'Arial Hebrew', 'Noto Sans Hebrew', 'Segoe UI', ",
      indic: "'Nirmala UI', 'Noto Sans Devanagari', 'Segoe UI', ",
      cjk: "'Yu Gothic', 'Malgun Gothic', 'Microsoft YaHei', 'Noto Serif CJK JP', ",
      thai: "'Thonburi', 'Leelawadee UI', 'Noto Sans Thai', 'Segoe UI', ",
      myanmar: "'Myanmar Text', 'Noto Sans Myanmar', 'Segoe UI', ",
      khmer: "'Khmer UI', 'Noto Sans Khmer', 'Segoe UI', ",
      lao: "'Lao UI', 'Noto Sans Lao', 'Segoe UI', ",
      ethiopic: "'Nyala', 'Noto Sans Ethiopic', 'Segoe UI', ",
      georgian: "'Sylfaen', 'Noto Sans Georgian', 'Segoe UI', ",
      armenian: "'Arial Armenian', 'Noto Sans Armenian', 'Segoe UI', ",
      tibetan: "'Microsoft Himalaya', 'Noto Serif Tibetan', 'Segoe UI', ",
      cherokee: "'Plantagenet Cherokee', 'Noto Sans Cherokee', 'Segoe UI', ",
      greek: "'Noto Serif', Georgia, 'Segoe UI', ",
    };
    families = `${scriptFonts[script] ?? ''}${FALLBACKS}`;
  }

  return `${italic ? 'italic ' : ''}${weight} ${px}px ${families}`;
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  return canvas;
}

function makeTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function shuffledLanguages(random) {
  const items = [...LANGUAGES];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** Opaque rose painted canvas, crowded with phrases. Used as a petal map. */
export function makePetalTexture({ seed = 1, width = 768, height = 1024, ring = 0 } = {}) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const random = mulberry32((seed ^ Math.imul(ring + 1, 0x9e3779b1)) >>> 0);
  const w = canvas.width;
  const h = canvas.height;

  // Deep cherry base, shifting with the ring so each layer reads separately.
  const base = ctx.createLinearGradient(0, 0, w * 0.12, h);
  base.addColorStop(0, ring < 2 ? '#9d2858' : '#8c214b');
  base.addColorStop(0.43, ring < 2 ? '#e3588c' : '#d9467c');
  base.addColorStop(0.76, '#b52e61');
  base.addColorStop(1, '#651233');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  const light = ctx.createRadialGradient(
    w * (0.3 + random() * 0.4), h * (0.18 + random() * 0.28), 0,
    w * 0.48, h * 0.36, Math.max(w, h) * 0.72,
  );
  light.addColorStop(0, 'rgba(255, 196, 214, 0.56)');
  light.addColorStop(0.28, 'rgba(245, 100, 151, 0.24)');
  light.addColorStop(1, 'rgba(62, 5, 32, 0.2)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 7; i += 1) {
    const x = random() * w;
    const y = random() * h;
    const radius = Math.min(w, h) * (0.08 + random() * 0.18);
    const pocket = ctx.createRadialGradient(x, y, 0, x, y, radius);
    pocket.addColorStop(0, `rgba(255, 196, 212, ${0.05 + random() * 0.1})`);
    pocket.addColorStop(1, 'rgba(255, 196, 212, 0)');
    ctx.fillStyle = pocket;
    ctx.fillRect(0, 0, w, h);
  }

  // Fine silk veins.
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 76; i += 1) {
    const x = random() * w;
    const sway = (random() - 0.5) * w * 0.08;
    ctx.beginPath();
    ctx.moveTo(x, h * (0.16 + random() * 0.25));
    ctx.bezierCurveTo(
      x + sway, h * 0.43,
      x - sway * 0.55, h * 0.72,
      x + (random() - 0.5) * w * 0.05, h * (0.82 + random() * 0.18),
    );
    ctx.strokeStyle = random() > 0.5
      ? `rgba(255, 202, 218, ${0.04 + random() * 0.08})`
      : `rgba(69, 5, 34, ${0.03 + random() * 0.06})`;
    ctx.lineWidth = 0.5 + random() * 1.25;
    ctx.stroke();
  }
  ctx.restore();

  // The words themselves: one column of love letters running up each petal.
  // Keep the font smaller than the line step so rows never touch or overlap.
  const phrases = shuffledLanguages(random);
  const lineCount = 18 + Math.floor(random() * 5);
  const top = h * 0.06;
  const bottom = h * 0.94;
  const lineStep = (bottom - top) / (lineCount - 1);
  const sideMargin = w * 0.1;
  const maxTextWidth = w - sideMargin * 2;
  const maxFontSize = Math.max(18, Math.floor(lineStep * 0.76));

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < lineCount; i += 1) {
    const entry = phrases[(i * 5 + ring * 17) % phrases.length];
    const text = entry.text;
    const weight = random() > 0.7 ? 700 : 500;
    const italic = random() > 0.78;
    let size = Math.min(maxFontSize, 28 + Math.floor(random() * 11));
    ctx.font = fontFor(entry, { weight, italic, px: size });

    while (size > 16 && ctx.measureText(text).width > maxTextWidth) {
      size -= 1;
      ctx.font = fontFor(entry, { weight, italic, px: size });
    }
    if (ctx.measureText(text).width > maxTextWidth) continue;

    ctx.globalAlpha = 0.42 + random() * 0.38;
    ctx.fillStyle = random() > 0.42 ? '#fff0f4' : '#ffd6e2';
    ctx.fillText(text, w / 2, top + i * lineStep);
  }

  ctx.restore();
  return makeTexture(canvas);
}

/** One transparent line of text. Returns texture plus its natural aspect ratio. */
export function makePhraseTexture(
  entry,
  { width = 1024, height = 256, color = '#ffe9f0', weight = 500, italic = false } = {},
) {
  const phrase = entry?.text ?? '';
  const direction = entry?.rtl ? 'rtl' : 'ltr';
  const maxWidth = width * 0.82;
  const maxHeight = height * 0.64;
  let size = Math.max(1, Math.floor(maxHeight / 1.15));

  // Measure on a probe canvas so the final texture can be cropped tight to the
  // words. This removes the empty side margins and keeps the spacing between
  // floating words even.
  const probe = makeCanvas(8, 8).getContext('2d');
  probe.textAlign = 'center';
  probe.textBaseline = 'middle';
  probe.direction = direction;
  while (size > 8) {
    probe.font = fontFor(entry, { weight, italic, px: size });
    if (probe.measureText(phrase).width <= maxWidth) break;
    size -= 1;
  }
  probe.font = fontFor(entry, { weight, italic, px: size });
  const measured = Math.min(maxWidth, probe.measureText(phrase).width);
  const paddedWidth = Math.min(width * 1.4, Math.max(96, Math.ceil(measured + height * 0.44)));

  const canvas = makeCanvas(paddedWidth, height);
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = direction;
  ctx.font = fontFor(entry, { weight, italic, px: size });
  ctx.fillStyle = color;
  ctx.fillText(phrase, canvas.width / 2, canvas.height / 2);

  return { texture: makeTexture(canvas), aspect: canvas.width / canvas.height };
}

/** Transparent strip of mint phrases for a tube wrapped along the stem. */
export function makeStemTexture({ seed = 1, width = 2048, height = 256 } = {}) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);
  const phrases = shuffledLanguages(random);
  const margin = 30;
  const rowHeight = (canvas.height - margin * 2) / 3;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let row = 0; row < 3; row += 1) {
    let cursor = margin;
    let index = Math.floor(random() * phrases.length);

    while (cursor < canvas.width - margin) {
      const entry = phrases[index % phrases.length];
      const weight = random() > 0.65 ? 700 : 500;
      const italic = random() > 0.7;
      const maxWidth = Math.min(430, canvas.width - margin - cursor);
      if (maxWidth < 40) break;
      // Shrink the font to fit the lane instead of squeezing the letters together.
      let px = 24 + Math.floor(random() * 12);
      let phraseWidth = 0;
      ctx.font = fontFor(entry, { weight, italic, px });
      phraseWidth = ctx.measureText(entry.text).width;
      while (px > 14 && phraseWidth > maxWidth) {
        px -= 1;
        ctx.font = fontFor(entry, { weight, italic, px });
        phraseWidth = ctx.measureText(entry.text).width;
      }
      if (phraseWidth > maxWidth) { index += 1; cursor += 18; continue; }

      ctx.save();
      ctx.globalAlpha = 0.42 + random() * 0.5;
      ctx.fillStyle = '#c4ffe0';
      const cx = cursor + phraseWidth / 2;
      const cy = margin + row * rowHeight + rowHeight / 2;
      if (random() > 0.82) {
        ctx.translate(cx, cy);
        ctx.rotate(Math.PI);
        ctx.fillText(entry.text, 0, 0);
      } else {
        ctx.fillText(entry.text, cx, cy);
      }
      ctx.restore();

      cursor += phraseWidth + 28 + random() * 34;
      index += 1;
    }
  }

  return makeTexture(canvas);
}

/** Transparent mint phrases running lengthwise for leaf UVs. */
export function makeLeafTexture({ seed = 1, width = 256, height = 1024 } = {}) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);
  const phrases = shuffledLanguages(random);
  const margin = 34;
  const columns = [canvas.width * 0.24, canvas.width * 0.5, canvas.width * 0.76];

  for (let column = 0; column < columns.length; column += 1) {
    let cursor = margin + random() * 28;
    let index = column * 7;

    while (cursor < canvas.height - margin) {
      const entry = phrases[index % phrases.length];
      const weight = random() > 0.65 ? 700 : 500;
      const italic = random() > 0.76;
      const maxRun = Math.min(canvas.height * 0.46, canvas.height - margin - cursor, canvas.width - 34);
      if (maxRun < 36) break;

      // Shrink the font to fit the leaf column rather than compressing the word.
      let px = 20 + Math.floor(random() * 10);
      let measured = 0;
      ctx.font = fontFor(entry, { weight, italic, px });
      measured = ctx.measureText(entry.text).width;
      while (px > 12 && measured > maxRun) {
        px -= 1;
        ctx.font = fontFor(entry, { weight, italic, px });
        measured = ctx.measureText(entry.text).width;
      }
      if (measured > maxRun) { index += 1; cursor += 16; continue; }

      ctx.save();
      ctx.translate(columns[column], cursor + measured / 2);
      ctx.rotate(random() > 0.5 ? Math.PI / 2 : -Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.direction = entry.rtl ? 'rtl' : 'ltr';
      ctx.globalAlpha = 0.5 + random() * 0.42;
      ctx.fillStyle = random() > 0.5 ? '#c4ffe0' : '#e4fff1';
      ctx.fillText(entry.text, 0, 0);
      ctx.restore();

      cursor += measured + 30 + random() * 28;
      index += 1;
    }
  }

  return makeTexture(canvas);
}
