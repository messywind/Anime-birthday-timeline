import { THEME_MAP } from '../data/animeBirthdays';
import type {
  CanvasSizeConfig,
  DisplayOptions,
  ThemeId,
  TimelineNode,
} from '../types/timeline';
import { computeExportPixels, formatDateLabel, formatMonthEn } from './dates';
import { computeZTimelineLayout, type NodePosition, type Vec2 } from './timelineLayout';

export interface ExportOptions {
  nodes: TimelineNode[];
  targetMonth: number;
  targetDay: number;
  themeId: ThemeId;
  canvasSize: CanvasSizeConfig;
  display: DisplayOptions;
  format: 'png' | 'jpeg';
  quality?: number;
}

function loadImgElement(src: string, crossOrigin?: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function fetchBlobToImage(
  fetchUrl: string,
  revokeQueue: string[]
): Promise<HTMLImageElement | null> {
  try {
    const resp = await fetch(fetchUrl, { cache: 'no-store' });
    if (!resp.ok) return null;
    const blob = await resp.blob();
    if (!blob.type.startsWith('image/') && blob.size < 100) return null;
    const objUrl = URL.createObjectURL(blob);
    revokeQueue.push(objUrl);
    return await loadImgElement(objUrl);
  } catch {
    return null;
  }
}

/**
 * CORS-proof avatar loader for Canvas 2D export:
 * 1. Local uploaded Data URLs / Blob URLs -> load directly
 * 2. Local Vite dev/preview server proxy (`/api/img-proxy?url=...`) -> 100% CORS-free!
 * 3. Direct CORS fetch with no-store (bypasses non-CORS cached browser response)
 * 4. Public CORS image proxy fallback (`images.weserv.nl`) for static deployments
 */
async function loadImageForCanvas(
  url: string,
  revokeQueue: string[]
): Promise<HTMLImageElement | null> {
  if (!url) return null;

  if (url.startsWith('data:') || url.startsWith('blob:')) {
    return await loadImgElement(url);
  }

  // Stage 1: Built-in proxy (works on root `/` and any configured subpath like `/anime-bday/`)
  const proxyUrl = new URL('./api/img-proxy', window.location.href);
  proxyUrl.searchParams.set('url', url);
  const proxied = await fetchBlobToImage(proxyUrl.toString(), revokeQueue);
  if (proxied) return proxied;

  // Stage 2: Direct CORS fetch (fresh, ignoring non-CORS SVG image cache)
  const direct = await fetchBlobToImage(url, revokeQueue);
  if (direct) return direct;

  // Stage 3: Public CORS proxy fallback for static hosting
  const stripped = url.replace(/^https?:\/\//i, '');
  const weserv = await fetchBlobToImage(
    `https://images.weserv.nl/?url=${encodeURIComponent(stripped)}`,
    revokeQueue
  );
  if (weserv) return weserv;

  return null;
}

function tracePoly(ctx: CanvasRenderingContext2D, pts: Vec2[], close = true) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  if (close) ctx.closePath();
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  fill?: string,
  stroke?: string,
  lineWidth = 2
) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawHazardStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colorA: string,
  colorB: string,
  alpha = 0.88
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.fillStyle = colorB;
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = colorA;
  const stripeW = 14;
  for (let sx = x - h - stripeW; sx < x + w + h; sx += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + h, y);
    ctx.lineTo(sx + h + stripeW, y);
    ctx.lineTo(sx + stripeW, y + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSparkStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  fill: string
) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outer);
  ctx.lineTo(cx + inner, cy - inner);
  ctx.lineTo(cx + outer, cy);
  ctx.lineTo(cx + inner, cy + inner);
  ctx.lineTo(cx, cy + outer);
  ctx.lineTo(cx - inner, cy + inner);
  ctx.lineTo(cx - outer, cy);
  ctx.lineTo(cx - inner, cy - inner);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Pure HTML5 Canvas 2D High-Resolution Print Exporter.
 * Mirrors the exact flowing silk Z-ribbon, staggered depth nodes, oversized friend hero,
 * prominent blessing banner, and CORS-proof avatar loading.
 */
export async function exportTimelineImage(opts: ExportOptions): Promise<{
  blob: Blob;
  widthPx: number;
  heightPx: number;
  filename: string;
  loadedAvatars: number;
  expectedAvatars: number;
}> {
  const {
    nodes,
    targetMonth,
    targetDay,
    themeId,
    canvasSize,
    display,
    format,
    quality = 0.95,
  } = opts;
  const theme = THEME_MAP[themeId];
  const { widthPx: rawW, heightPx: rawH, aspectRatio } = computeExportPixels(
    canvasSize.unit,
    canvasSize.width,
    canvasSize.height,
    canvasSize.dpi
  );

  const MAX_EDGE = 9600;
  let widthPx = rawW;
  let heightPx = rawH;
  if (widthPx > MAX_EDGE || heightPx > MAX_EDGE) {
    const ratio = Math.min(MAX_EDGE / widthPx, MAX_EDGE / heightPx);
    widthPx = Math.round(widthPx * ratio);
    heightPx = Math.round(heightPx * ratio);
  }

  const virtualW = 1800;
  const virtualH = Math.max(
    540,
    Math.min(2600, Math.round(virtualW / Math.max(0.45, Math.min(4.0, aspectRatio))))
  );
  const scaleX = widthPx / virtualW;
  const scaleY = heightPx / virtualH;

  const chaosLevel = display.chaosLevel ?? 1.0;
  const layout = computeZTimelineLayout(
    virtualW,
    virtualH,
    nodes,
    display.avatarScale,
    chaosLevel
  );

  const revokeQueue: string[] = [];
  const loadedImages = new Map<string, HTMLImageElement>();
  const expectedAvatars = nodes.filter((n) => Boolean(n.avatarUrl)).length;

  try {
    await Promise.all(
      nodes.map(async (node) => {
        if (!node.avatarUrl) return;
        const img = await loadImageForCanvas(node.avatarUrl, revokeQueue);
        if (img) loadedImages.set(node.id, img);
      })
    );

    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const canvas = document.createElement('canvas');
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('浏览器不支持 Canvas 2D 导出');

    ctx.scale(scaleX, scaleY);

    // 1. Base Background + Grid + Halftone Dots
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, virtualW, virtualH);

    ctx.save();
    ctx.strokeStyle = theme.gridColor;
    ctx.lineWidth = 1.2;
    for (let gx = 0; gx <= virtualW; gx += 72) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, virtualH);
      ctx.stroke();
    }
    for (let gy = 0; gy <= virtualH; gy += 72) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(virtualW, gy);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.fillStyle = theme.dotColor;
    const dotR = themeId === 'pop-manga' ? 1.8 : 1.2;
    for (let dx = 3; dx < virtualW; dx += 18) {
      for (let dy = 3; dy < virtualH; dy += 18) {
        ctx.beginPath();
        ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    const targetDateStr = formatDateLabel(targetMonth, targetDay);
    const beforeRange =
      layout.beforePositions.length > 0
        ? `${layout.beforePositions[0].node.dateLabel}–${layout.beforePositions[layout.beforePositions.length - 1].node.dateLabel}`
        : '';
    const afterRange =
      layout.afterPositions.length > 0
        ? `${layout.afterPositions[0].node.dateLabel}–${layout.afterPositions[layout.afterPositions.length - 1].node.dateLabel}`
        : '';

    // 2. HUD Decorations & Editorial Watermarks
    if (display.showHudDecor) {
      ctx.save();
      ctx.globalAlpha = 0.78;
      drawPolygon(
        ctx,
        [
          [virtualW * 0.64, 0],
          [virtualW, 0],
          [virtualW, virtualH * 0.48],
          [virtualW * 0.52, virtualH * 0.48],
        ],
        theme.bgSecondary
      );
      drawPolygon(
        ctx,
        [
          [0, virtualH * 0.54],
          [virtualW * 0.39, virtualH * 0.54],
          [virtualW * 0.24, virtualH],
          [0, virtualH],
        ],
        theme.bgSecondary
      );
      ctx.restore();

      // Speed Slash Lines
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = theme.accent;
      ctx.setLineDash([24, 18]);
      ctx.beginPath();
      ctx.moveTo(virtualW * 0.14, virtualH * 0.66);
      ctx.lineTo(virtualW * 0.88, virtualH * 0.31);
      ctx.stroke();

      ctx.strokeStyle = theme.accentSecondary;
      ctx.setLineDash([10, 22]);
      ctx.beginPath();
      ctx.moveTo(virtualW * 0.18, virtualH * 0.72);
      ctx.lineTo(virtualW * 0.84, virtualH * 0.41);
      ctx.stroke();
      ctx.restore();

      // Watermarks
      ctx.save();
      ctx.fillStyle = theme.watermarkColor;
      ctx.font = `800 ${Math.min(virtualW * 0.105, virtualH * 0.26)}px "Syne", "Chakra Petch", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(targetDateStr, virtualW * 0.04, virtualH * 0.545);

      ctx.font = `800 ${Math.min(virtualW * 0.075, virtualH * 0.18)}px "Syne", "Chakra Petch", sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText('CHRONO', virtualW * 0.96, virtualH * 0.545);
      ctx.restore();

      // Floating ACG Particles
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.save();
      ctx.translate(virtualW * 0.045, virtualH * 0.41);
      ctx.rotate((32 * Math.PI) / 180);
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, 12, 12);
      ctx.restore();

      ctx.save();
      ctx.translate(virtualW * 0.935, virtualH * 0.62);
      ctx.rotate((-24 * Math.PI) / 180);
      ctx.fillStyle = theme.accentSecondary;
      ctx.fillRect(0, 0, 14, 14);
      ctx.restore();

      ctx.strokeStyle = theme.accentTertiary;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(virtualW * 0.29, virtualH * 0.44);
      ctx.lineTo(virtualW * 0.29 + 14, virtualH * 0.44);
      ctx.moveTo(virtualW * 0.29 + 7, virtualH * 0.44 - 7);
      ctx.lineTo(virtualW * 0.29 + 7, virtualH * 0.44 + 7);
      ctx.stroke();

      ctx.strokeStyle = theme.accent;
      ctx.beginPath();
      ctx.moveTo(virtualW * 0.7, virtualH * 0.59);
      ctx.lineTo(virtualW * 0.7 + 14, virtualH * 0.59);
      ctx.moveTo(virtualW * 0.7 + 7, virtualH * 0.59 - 7);
      ctx.lineTo(virtualW * 0.7 + 7, virtualH * 0.59 + 7);
      ctx.stroke();
      ctx.restore();

      // Corner HUD Brackets
      ctx.save();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = theme.accent;
      ctx.beginPath();
      ctx.moveTo(26, 62);
      ctx.lineTo(26, 26);
      ctx.lineTo(62, 26);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(virtualW - 62, virtualH - 26);
      ctx.lineTo(virtualW - 26, virtualH - 26);
      ctx.lineTo(virtualW - 26, virtualH - 62);
      ctx.stroke();

      ctx.strokeStyle = theme.accentSecondary;
      ctx.beginPath();
      ctx.moveTo(virtualW - 62, 26);
      ctx.lineTo(virtualW - 26, 26);
      ctx.lineTo(virtualW - 26, 62);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(26, virtualH - 62);
      ctx.lineTo(26, virtualH - 26);
      ctx.lineTo(62, virtualH - 26);
      ctx.stroke();
      ctx.restore();

      // Hazard Stripes
      const hazardB = themeId === 'zzz' ? '#111217' : theme.accentSecondary;
      const hazardAlpha = themeId === 'blue-archive' ? 0.45 : 0.88;
      drawHazardStrip(
        ctx,
        virtualW * 0.72,
        24,
        virtualW * 0.22,
        10,
        theme.accent,
        hazardB,
        hazardAlpha
      );
      drawHazardStrip(
        ctx,
        virtualW * 0.06,
        virtualH - 34,
        virtualW * 0.2,
        10,
        theme.accent,
        hazardB,
        hazardAlpha
      );
    }

    // 3. Top Header & Bottom Metadata
    const headlineW = Math.min(540, Math.max(300, display.headline.length * 18));
    drawPolygon(
      ctx,
      [
        [56, 22],
        [56 + headlineW, 22],
        [42 + headlineW, 56],
        [42, 56],
      ],
      theme.accent,
      themeId === 'pop-manga' ? '#111114' : undefined,
      2.5
    );
    ctx.fillStyle = theme.textOnAccent;
    ctx.font = '800 20px "Chakra Petch", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(display.headline, 64, 45);

    ctx.fillStyle = theme.textSecondary;
    ctx.font = '700 13px "JetBrains Mono", "Noto Sans SC", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      `${display.subHeadline} · ${beforeRange} ➔ ${targetDateStr} ➔ ${afterRange}`,
      virtualW - 56,
      54
    );

    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText(
      `SPEC: ${canvasSize.width}×${canvasSize.height}${canvasSize.unit.toUpperCase()} // Z-RIBBON ARCHIVE // ${formatMonthEn(targetMonth)}.${String(targetDay).padStart(2, '0')}`,
      virtualW - 76,
      virtualH - 25
    );

    // 4. LAYER 1: GLOSSY MULTI-LAYER SILK Z-RIBBON (ZERO DASHES!)
    ctx.save();
    // Back Folded Underside Silk Ribbon
    tracePoly(ctx, layout.backRibbonPolygon, true);
    if (themeId === 'pop-manga') {
      ctx.fillStyle = '#111114';
      ctx.globalAlpha = 0.94;
    } else {
      const backGrad = ctx.createLinearGradient(virtualW, 0, 0, virtualH);
      backGrad.addColorStop(0, theme.railSecondary);
      backGrad.addColorStop(0.5, theme.railPrimary);
      backGrad.addColorStop(1, theme.accentTertiary);
      ctx.fillStyle = backGrad;
      ctx.globalAlpha = 0.36;
    }
    ctx.fill();
    ctx.restore();

    // Main Variable-Width Satin Silk Ribbon
    ctx.save();
    const mainGrad = ctx.createLinearGradient(0, 0, virtualW, virtualH);
    mainGrad.addColorStop(0, theme.railPrimary);
    mainGrad.addColorStop(0.48, theme.accentTertiary);
    mainGrad.addColorStop(0.56, theme.railPrimary);
    mainGrad.addColorStop(1, theme.railSecondary);

    if (themeId !== 'pop-manga') {
      ctx.shadowColor = theme.railPrimary;
      ctx.shadowBlur = 18;
    }
    tracePoly(ctx, layout.mainRibbonPolygon, true);
    ctx.fillStyle = mainGrad;
    ctx.globalAlpha = 0.96;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = themeId === 'pop-manga' ? '#111114' : theme.railPrimary;
    ctx.lineWidth = themeId === 'pop-manga' ? 3.2 : 1.6;
    ctx.stroke();

    // Glossy Continuous Satin Specular Sheen Band
    tracePoly(ctx, layout.innerSheenPolygon, true);
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = themeId === 'zzz' ? 0.38 : themeId === 'blue-archive' ? 0.56 : 0.34;
    ctx.fill();

    // Crisp Continuous Satin Edge Rims
    tracePoly(ctx, layout.topRimPoints, false);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = themeId === 'pop-manga' ? 0.4 : 0.65;
    ctx.stroke();

    tracePoly(ctx, layout.bottomRimPoints, false);
    ctx.strokeStyle = themeId === 'zzz' ? '#090A0E' : theme.accentSecondary;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = themeId === 'pop-manga' ? 0.7 : 0.45;
    ctx.stroke();

    // Continuous Tapered Secondary Weaving Silk Streamer
    tracePoly(ctx, layout.accentRibbonPolygon, true);
    ctx.fillStyle = theme.accentSecondary;
    ctx.globalAlpha = 0.92;
    ctx.fill();
    ctx.strokeStyle = themeId === 'pop-manga' ? '#111114' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = themeId === 'pop-manga' ? 2 : 0.9;
    ctx.stroke();
    ctx.restore();

    // Node renderer helper
    const drawNode = (pos: NodePosition) => {
      const { node, x, y, radius, tiltDeg } = pos;
      const isCenter = node.role === 'center';
      const ringAccent = isCenter ? theme.centerBorder : node.accentColor || theme.accent;

      // Center Hero Multilayer Framing
      if (isCenter) {
        ctx.save();
        const halo = ctx.createRadialGradient(x, y, radius * 0.3, x, y, radius + 44);
        halo.addColorStop(0, theme.isDark ? 'rgba(216,250,0,0.32)' : 'rgba(0,149,255,0.24)');
        halo.addColorStop(0.65, 'rgba(255,78,26,0.10)');
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(x, y, radius + 44, 0, Math.PI * 2);
        ctx.fill();

        // Tilted Orbit Ring 1
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((-18 * Math.PI) / 180);
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = themeId === 'pop-manga' ? 3.5 : 2.6;
        ctx.setLineDash(themeId === 'blue-archive' ? [34, 10, 8, 10] : [24, 10, 6, 10]);
        ctx.beginPath();
        ctx.ellipse(0, 0, radius + 54, radius * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Tilted Orbit Ring 2
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((14 * Math.PI) / 180);
        ctx.strokeStyle = theme.accentSecondary;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([14, 12]);
        ctx.beginPath();
        ctx.ellipse(0, 0, radius + 46, radius * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Outer Tech Ring
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = themeId === 'pop-manga' ? 3.5 : 2.5;
        ctx.setLineDash([22, 9, 5, 9]);
        ctx.beginPath();
        ctx.arc(x, y, radius + 17, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Flanking Kinetic Ribbon Wings
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((-3 * Math.PI) / 180);
        const wingFont = Math.max(18, radius * 0.145);

        if (themeId === 'pop-manga') {
          drawPolygon(
            ctx,
            [
              [-radius - 208, -16],
              [-radius - 18, -16],
              [-radius - 36, 22],
              [-radius - 226, 22],
            ],
            '#111114'
          );
        }
        drawPolygon(
          ctx,
          [
            [-radius - 214, -21],
            [-radius - 24, -21],
            [-radius - 42, 17],
            [-radius - 232, 17],
          ],
          theme.accent,
          themeId === 'pop-manga' ? '#111114' : undefined,
          2.8
        );
        ctx.fillStyle = theme.textOnAccent;
        ctx.font = `800 ${wingFont}px "Chakra Petch", "Noto Sans SC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('★ BIRTHDAY', -radius - 128, 6);

        if (themeId === 'pop-manga') {
          drawPolygon(
            ctx,
            [
              [radius + 42, -16],
              [radius + 232, -16],
              [radius + 214, 22],
              [radius + 24, 22],
            ],
            '#111114'
          );
        }
        drawPolygon(
          ctx,
          [
            [radius + 36, -21],
            [radius + 226, -21],
            [radius + 208, 17],
            [radius + 18, 17],
          ],
          theme.accentSecondary,
          themeId === 'pop-manga' ? '#111114' : undefined,
          2.8
        );
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(
          `${formatMonthEn(targetMonth)} ${String(targetDay).padStart(2, '0')} ★`,
          radius + 124,
          6
        );
        ctx.restore();

        // Sparkle Stars
        drawSparkStar(ctx, x - radius - 23, y - radius + 11, 16, 4.5, theme.accent);
        drawSparkStar(ctx, x + radius + 28, y - radius + 22, 13, 3.8, theme.accentSecondary);
        ctx.restore();
      }

      // Drop Shadow / Comic Shadow
      ctx.beginPath();
      if (themeId === 'pop-manga') {
        ctx.arc(x + (isCenter ? 9 : 6), y + (isCenter ? 9 : 6), radius + (isCenter ? 7 : 4), 0, Math.PI * 2);
        ctx.fillStyle = '#111114';
      } else {
        ctx.arc(x + (isCenter ? 6 : 4), y + (isCenter ? 10 : 7), radius + (isCenter ? 6 : 4), 0, Math.PI * 2);
        ctx.fillStyle = theme.isDark ? 'rgba(0,0,0,0.52)' : 'rgba(19,33,60,0.16)';
      }
      ctx.fill();

      // Outer Frame Ring
      ctx.beginPath();
      ctx.arc(x, y, radius + (isCenter ? 8 : 5), 0, Math.PI * 2);
      ctx.fillStyle = theme.bg;
      ctx.fill();
      ctx.strokeStyle = ringAccent;
      ctx.lineWidth = isCenter ? 5.5 : themeId === 'pop-manga' ? 3.5 : 3.2;
      ctx.stroke();

      if (themeId !== 'pop-manga') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, radius + (isCenter ? 13 : 9.5), 0, Math.PI * 2);
        ctx.strokeStyle = ringAccent;
        ctx.globalAlpha = 0.68;
        ctx.lineWidth = isCenter ? 1.8 : 1.3;
        ctx.setLineDash(isCenter ? [18, 7] : [9, 7]);
        ctx.stroke();
        ctx.restore();
      }

      // Circular Clipped Avatar
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius - 1.5, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = theme.bgSecondary;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

      const img = loadedImages.get(node.id);
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const boxSize = radius * 2 * node.avatarCrop.zoom;
        const imgRatio = img.naturalWidth / img.naturalHeight;
        let drawW = boxSize;
        let drawH = boxSize;
        if (imgRatio > 1) {
          drawW = boxSize * imgRatio;
        } else {
          drawH = boxSize / imgRatio;
        }
        const dx = x - drawW / 2 + (node.avatarCrop.offsetX / 100) * radius * 2;
        const dy = y - drawH / 2 + (node.avatarCrop.offsetY / 100) * radius * 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      } else {
        ctx.strokeStyle = ringAccent;
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x - radius, y + radius);
        ctx.lineTo(x + radius, y - radius);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = ringAccent;
        ctx.font = `900 ${radius * 0.54}px "Noto Sans SC", "Chakra Petch", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText((node.name || '?').slice(0, 2), x, y + radius * 0.16);
      }
      ctx.restore();

      // Inner Rim
      ctx.beginPath();
      ctx.arc(x, y, radius - 1, 0, Math.PI * 2);
      ctx.strokeStyle = themeId === 'pop-manga' ? '#111114' : 'rgba(255,255,255,0.26)';
      ctx.lineWidth = themeId === 'pop-manga' ? 2.6 : 1.3;
      ctx.stroke();

      // Tilted High-Legibility ACG Placard (Matches TimelineCanvas 1:1)
      ctx.save();
      ctx.translate(x, pos.nameY);
      ctx.rotate((tiltDeg * Math.PI) / 180);
      ctx.translate(-x, -pos.nameY);

      if (isCenter) {
        ctx.font = `900 ${pos.fontSizeName}px "Noto Sans SC", "Chakra Petch", sans-serif`;
        const measuredW = ctx.measureText(node.name).width;
        const namePlateW = Math.max(radius * 1.55, measuredW + 52);
        const namePlateH = pos.fontSizeName * 1.44;
        const npX = x - namePlateW / 2;
        const npY = pos.nameY - namePlateH * 0.72;

        if (themeId === 'pop-manga') {
          drawRoundedRect(ctx, npX + 4, npY + 4, namePlateW, namePlateH, 4);
          ctx.fillStyle = '#111114';
          ctx.fill();
        }

        drawRoundedRect(ctx, npX, npY, namePlateW, namePlateH, themeId === 'zzz' ? 3 : 6);
        ctx.fillStyle = theme.accent;
        ctx.fill();
        ctx.strokeStyle = themeId === 'pop-manga' ? '#111114' : theme.accent;
        ctx.lineWidth = themeId === 'pop-manga' ? 2.4 : 2;
        ctx.stroke();

        ctx.fillStyle = theme.textOnAccent;
        ctx.textAlign = 'center';
        ctx.fillText(node.name, x, pos.nameY + pos.fontSizeName * 0.16);

        // Center Hero Date Stamp
        const datePlateW = Math.max(radius * 0.95, pos.fontSizeDate * 4.8);
        const datePlateH = pos.fontSizeDate * 1.44;
        drawPolygon(
          ctx,
          [
            [x - datePlateW / 2 + 6, pos.dateY - datePlateH * 0.68],
            [x + datePlateW / 2, pos.dateY - datePlateH * 0.68],
            [x + datePlateW / 2 - 6, pos.dateY + datePlateH * 0.34],
            [x - datePlateW / 2, pos.dateY + datePlateH * 0.34],
          ],
          theme.accentSecondary,
          themeId === 'pop-manga' ? '#111114' : undefined,
          2
        );

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `800 ${pos.fontSizeDate}px "JetBrains Mono", "Chakra Petch", monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(node.dateLabel, x, pos.dateY + pos.fontSizeDate * 0.08);

        // Center Hero SUPER EYE-CATCHING BLESSING BANNER
        const blessingText = (node.series || '').trim();
        if (blessingText) {
          ctx.font = `900 ${pos.fontSizeSeries}px "Chakra Petch", "Noto Sans SC", sans-serif`;
          const fullBlessing = `✦ ${blessingText} ✦`;
          const bw = Math.max(
            radius * 2.35,
            Math.min(virtualW * 0.48, ctx.measureText(fullBlessing).width + 60)
          );
          const bh = pos.fontSizeSeries * 1.78;

          ctx.save();
          if (themeId === 'pop-manga') {
            drawPolygon(
              ctx,
              [
                [x - bw / 2 + 13, pos.seriesY - bh * 0.62 + 4],
                [x + bw / 2 + 4, pos.seriesY - bh * 0.62 + 4],
                [x + bw / 2 - 9, pos.seriesY + bh * 0.38 + 4],
                [x - bw / 2 + 4, pos.seriesY + bh * 0.38 + 4],
              ],
              '#111114'
            );
          } else {
            ctx.globalAlpha = 0.78;
            drawPolygon(
              ctx,
              [
                [x - bw / 2 + 12, pos.seriesY - bh * 0.62 + 3],
                [x + bw / 2 + 3, pos.seriesY - bh * 0.62 + 3],
                [x + bw / 2 - 10, pos.seriesY + bh * 0.38 + 3],
                [x - bw / 2 + 3, pos.seriesY + bh * 0.38 + 3],
              ],
              theme.accentSecondary
            );
            ctx.globalAlpha = 1;
          }
          ctx.restore();

          const bannerFill =
            themeId === 'zzz'
              ? '#141722'
              : themeId === 'blue-archive'
              ? '#13213C'
              : '#2541FF';

          drawPolygon(
            ctx,
            [
              [x - bw / 2 + 10, pos.seriesY - bh * 0.64],
              [x + bw / 2, pos.seriesY - bh * 0.64],
              [x + bw / 2 - 10, pos.seriesY + bh * 0.36],
              [x - bw / 2, pos.seriesY + bh * 0.36],
            ],
            bannerFill,
            themeId === 'pop-manga' ? '#111114' : theme.accent,
            themeId === 'pop-manga' ? 2.6 : 2.2
          );

          ctx.fillStyle = themeId === 'zzz' ? theme.accent : '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.fillText(fullBlessing, x, pos.seriesY + pos.fontSizeSeries * 0.08);
        }
      } else {
        // Character Node: Bold Chamfered Nameplate with Character-Color Neon Slash
        ctx.font = `900 ${pos.fontSizeName}px "Noto Sans SC", "Chakra Petch", sans-serif`;
        const nameTextW = ctx.measureText(node.name).width;
        const namePlateW = Math.max(radius * 2.25, Math.min(228, nameTextW + 38));
        const namePlateH = pos.fontSizeName * 1.52;
        const npLeft = x - namePlateW / 2;
        const npTop = pos.nameY - namePlateH * 0.66;
        const npRight = x + namePlateW / 2;
        const npBot = npTop + namePlateH;
        const cut = themeId === 'blue-archive' ? 6 : 8;

        drawPolygon(
          ctx,
          [
            [npLeft + cut + 4, npTop + 4],
            [npRight + 4, npTop + 4],
            [npRight - cut + 4, npBot + 4],
            [npLeft + 4, npBot + 4],
          ],
          themeId === 'pop-manga'
            ? '#111114'
            : theme.isDark
            ? 'rgba(0,0,0,0.68)'
            : 'rgba(19,33,60,0.18)'
        );

        drawPolygon(
          ctx,
          [
            [npLeft + cut, npTop],
            [npRight, npTop],
            [npRight - cut, npBot],
            [npLeft, npBot],
          ],
          themeId === 'zzz' ? '#11141D' : '#FFFFFF',
          themeId === 'pop-manga' ? '#111114' : ringAccent,
          themeId === 'pop-manga' ? 2.4 : 1.9
        );

        drawPolygon(
          ctx,
          [
            [npLeft + cut, npTop],
            [npLeft + cut + 7, npTop],
            [npLeft + 7, npBot],
            [npLeft, npBot],
          ],
          ringAccent
        );

        ctx.fillStyle = themeId === 'zzz' ? '#FFFFFF' : '#111622';
        ctx.textAlign = 'center';
        ctx.fillText(node.name, x + 3, npTop + namePlateH * 0.7);

        // Character Node: High-Contrast Split Ticket Pill ([ Date | Anime Series ])
        const seriesLabel =
          display.showSeriesTag && node.series
            ? node.series.length > 10
              ? `${node.series.slice(0, 9)}…`
              : node.series
            : '';

        ctx.font = `800 ${pos.fontSizeDate}px "JetBrains Mono", "Chakra Petch", monospace`;
        const datePlateW = Math.max(58, ctx.measureText(node.dateLabel).width + 18);
        const datePlateH = pos.fontSizeDate * 1.62;

        ctx.font = `800 ${pos.fontSizeSeries}px "Noto Sans SC", sans-serif`;
        const seriesPillW = seriesLabel
          ? Math.max(66, Math.min(150, ctx.measureText(seriesLabel).width + 22))
          : 0;
        const splitTotalW = seriesLabel ? datePlateW + seriesPillW : datePlateW;

        const totalLeft = x - splitTotalW / 2;
        const pillTop = pos.dateY - datePlateH * 0.64;
        const pillBot = pillTop + datePlateH;
        const splitX = totalLeft + datePlateW;
        const totalRight = totalLeft + splitTotalW;
        const skew = 5;

        drawPolygon(
          ctx,
          [
            [totalLeft + skew + 3, pillTop + 3],
            [totalRight + 3, pillTop + 3],
            [totalRight - skew + 3, pillBot + 3],
            [totalLeft + 3, pillBot + 3],
          ],
          themeId === 'pop-manga'
            ? '#111114'
            : theme.isDark
            ? 'rgba(0,0,0,0.62)'
            : 'rgba(19,33,60,0.16)'
        );

        // Solid Vibrant Date Block
        drawPolygon(
          ctx,
          [
            [totalLeft + skew, pillTop],
            [splitX + (seriesLabel ? 2 : 0), pillTop],
            [splitX - (seriesLabel ? 3 : skew), pillBot],
            [totalLeft, pillBot],
          ],
          ringAccent,
          themeId === 'pop-manga' ? '#111114' : ringAccent,
          themeId === 'pop-manga' ? 2 : 1.4
        );

        ctx.fillStyle = '#0B0D12';
        ctx.font = `800 ${pos.fontSizeDate}px "JetBrains Mono", "Chakra Petch", monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(node.dateLabel, totalLeft + datePlateW / 2 + 1, pillTop + datePlateH * 0.72);

        // Bold High-Contrast Anime Series Block
        if (seriesLabel) {
          const seriesBg =
            themeId === 'zzz'
              ? '#1B2030'
              : themeId === 'blue-archive'
              ? '#13264A'
              : '#FFD400';

          drawPolygon(
            ctx,
            [
              [splitX + 2, pillTop],
              [totalRight, pillTop],
              [totalRight - skew, pillBot],
              [splitX - 3, pillBot],
            ],
            seriesBg,
            themeId === 'pop-manga' ? '#111114' : ringAccent,
            themeId === 'pop-manga' ? 2 : 1.5
          );

          ctx.fillStyle = themeId === 'pop-manga' ? '#111114' : '#F8FAFF';
          ctx.font = `800 ${pos.fontSizeSeries}px "Noto Sans SC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(seriesLabel, splitX + seriesPillW / 2 - 1, pillTop + datePlateH * 0.71);
        }
      }

      ctx.restore();
    };

    // LAYER 2: Background-depth nodes
    const nonCenter = [...layout.beforePositions, ...layout.afterPositions];
    for (const pos of nonCenter.filter((p) => p.zOrder === 0)) drawNode(pos);

    // LAYER 3: Foreground-depth nodes
    for (const pos of nonCenter.filter((p) => p.zOrder >= 1)) drawNode(pos);

    // LAYER 4: Giant Center Hero
    if (layout.centerPosition) drawNode(layout.centerPosition);

    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('导出图片失败，请重试'))),
        mime,
        format === 'jpeg' ? quality : undefined
      );
    });

    const ext = format === 'jpeg' ? 'jpg' : 'png';
    const filename = `anime-bday-${formatDateLabel(targetMonth, targetDay)}-${canvasSize.width}x${canvasSize.height}${canvasSize.unit}.${ext}`;

    return {
      blob,
      widthPx,
      heightPx,
      filename,
      loadedAvatars: loadedImages.size,
      expectedAvatars,
    };
  } finally {
    for (const objUrl of revokeQueue) {
      URL.revokeObjectURL(objUrl);
    }
  }
}
