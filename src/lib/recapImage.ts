/*
  Draws the weekly recap as a 1080 × 1920 story image (Instagram and WhatsApp stories).
  Plain canvas so it works offline and needs no extra library. Key content stays out of
  the top and bottom 200 px, where story apps put their own buttons.
*/

export interface RecapImageData {
  eyebrow: string;            // "Week 50 recap · 8 to 14 Dec"
  headline: string;           // "A steady week. Your trend moved 0.2 kg down."
  days: { label: string; kg?: number; today?: boolean }[];
  avg: number;
  avgLabel: string;           // "Week average 72.6 kg"
  tiles: { icon: string; tone: string; value: string; label: string }[];
}

const W = 1080, H = 1920, PAD = 96;
const C = {
  ink: '#0b0b0f', secondary: '#6a6f7d', tertiary: '#9ca1ae',
  border: '#ecedf0', accent: '#3a5bff', bar: '#ecedf0', missed: '#f3f4f6',
};
const FONT = "'Geist', ui-sans-serif, system-ui, sans-serif";

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function card(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = C.border;
  ctx.stroke();
}

function font(ctx: CanvasRenderingContext2D, weight: 500 | 600, size: number, tracking = 0) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in c) c.letterSpacing = `${tracking}px`;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxW && line) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].replace(/\s+\S*$/, '')}…`;
    return kept;
  }
  return lines;
}

export async function drawRecapImage(d: RecapImageData): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`600 76px ${FONT}`),
    document.fonts.load(`500 40px ${FONT}`),
  ]).catch(() => undefined);
  const [logo, ...icons] = await Promise.all([
    loadImage('/brand/logo.svg'),
    ...d.tiles.map((t) => loadImage(`/icons3d/${t.icon}.svg`)),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.textBaseline = 'alphabetic';

  // Warm recap background, same family as the recap card.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#fff1e5');
  bg.addColorStop(1, '#ffe8f0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Brand and eyebrow
  ctx.drawImage(logo, PAD, 200, 192, 64);
  font(ctx, 500, 38, -0.4);
  ctx.fillStyle = C.secondary;
  ctx.fillText(d.eyebrow, PAD, 352);

  // Headline
  font(ctx, 600, 76, -2);
  ctx.fillStyle = C.ink;
  const lines = wrap(ctx, d.headline, W - PAD * 2, 3);
  let y = 452;
  lines.forEach((l) => { ctx.fillText(l, PAD, y); y += 86; });

  // Week chart card
  // Shorter headlines give their room to the chart and tiles so the story stays balanced.
  const spare = 3 - lines.length;
  const cardY = y + 24, cardH = 440 + spare * 56, cardW = W - PAD * 2;
  card(ctx, PAD, cardY, cardW, cardH, 48);
  font(ctx, 600, 40, -0.6);
  ctx.fillStyle = C.ink;
  ctx.fillText('Your week', PAD + 48, cardY + 84);

  const vals = d.days.flatMap((x) => (x.kg != null ? [x.kg] : []));
  const lo = Math.min(...vals, d.avg) - 0.6, hi = Math.max(...vals, d.avg) + 0.2;
  const plotTop = cardY + 128, plotH = 170 + spare * 48, plotX = PAD + 40, plotW = cardW - 80;
  const colW = plotW / 7;
  const yFor = (v: number) => plotTop + (1 - (v - lo) / (hi - lo || 1)) * plotH;
  const bottom = plotTop + plotH;

  d.days.forEach((day, i) => {
    const cx = plotX + colW * i + colW / 2;
    if (day.kg == null) {
      rr(ctx, cx - 12, bottom - 28, 24, 28, 12);
      ctx.fillStyle = C.missed; ctx.fill();
    } else {
      const top = yFor(day.kg);
      rr(ctx, cx - 12, top, 24, bottom - top, 12);
      ctx.fillStyle = C.bar; ctx.fill();
    }
  });

  // Average line (dashed, accent), drawn over the bars, under the dots.
  ctx.save();
  ctx.setLineDash([14, 12]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = C.accent;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(plotX + 16, yFor(d.avg));
  ctx.lineTo(plotX + plotW - 16, yFor(d.avg));
  ctx.stroke();
  ctx.restore();

  d.days.forEach((day, i) => {
    const cx = plotX + colW * i + colW / 2;
    if (day.kg != null) {
      ctx.beginPath();
      ctx.arc(cx, yFor(day.kg), 15, 0, Math.PI * 2);
      ctx.fillStyle = day.today ? C.ink : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = C.ink; ctx.stroke();
    }
    font(ctx, 500, 30);
    ctx.fillStyle = day.kg == null ? C.tertiary : C.secondary;
    ctx.textAlign = 'center';
    ctx.fillText(day.label, cx, bottom + 56);
    ctx.textAlign = 'left';
  });

  // Legend
  const legY = cardY + cardH - 44;
  ctx.save();
  ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeStyle = C.accent;
  ctx.beginPath(); ctx.moveTo(PAD + 48, legY - 10); ctx.lineTo(PAD + 96, legY - 10); ctx.stroke();
  ctx.restore();
  font(ctx, 500, 30);
  ctx.fillStyle = C.secondary;
  ctx.fillText(d.avgLabel, PAD + 112, legY);

  // Highlight tiles, 2 × 2
  const gap = 24, tileW = (cardW - gap) / 2, tileH = 220 + spare * 14;
  const tilesY = cardY + cardH + 28;
  d.tiles.forEach((t, i) => {
    const x = PAD + (i % 2) * (tileW + gap);
    const ty = tilesY + Math.floor(i / 2) * (tileH + gap);
    card(ctx, x, ty, tileW, tileH, 40);
    rr(ctx, x + 32, ty + 32, 80, 80, 24);
    ctx.fillStyle = t.tone; ctx.fill();
    ctx.drawImage(icons[i], x + 40, ty + 40, 64, 64);
    font(ctx, 600, 52, -1.2);
    ctx.fillStyle = C.ink;
    ctx.fillText(t.value, x + 32, ty + tileH - 52);
    font(ctx, 500, 28);
    ctx.fillStyle = C.secondary;
    const label = wrap(ctx, t.label, tileW - 64, 1)[0];
    ctx.fillText(label, x + 32, ty + tileH - 18);
  });

  // Footer
  font(ctx, 500, 32, -0.2);
  ctx.fillStyle = C.secondary;
  ctx.textAlign = 'center';
  ctx.fillText('Tracked with takar.app', W / 2, H - 168);

  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}
