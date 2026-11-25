import type { TimelineNode } from '../types/timeline';

export interface Vec2 {
  x: number;
  y: number;
}

export interface RibbonSample {
  x: number;
  y: number;
  nx: number; // unit normal X
  ny: number; // unit normal Y
  tx: number; // unit tangent X
  ty: number; // unit tangent Y
  t: number; // 0..1 progress along entire ribbon
  halfWidth: number;
}

export interface NodePosition {
  node: TimelineNode;
  x: number;
  y: number;
  radius: number;
  depthScale: number;
  tiltDeg: number; // subtle playful sticker angle
  zOrder: number; // 0 = background layer, 1 = foreground layer, 2 = center hero
  nameY: number;
  dateY: number;
  seriesY: number;
  fontSizeName: number;
  fontSizeDate: number;
  fontSizeSeries: number;
}

export interface ZTimelineLayout {
  width: number;
  height: number;
  topY: number;
  centerY: number;
  bottomY: number;
  leftX: number;
  rightX: number;
  baseRadius: number;
  centerRadius: number;
  nodes: NodePosition[];
  beforePositions: NodePosition[];
  centerPosition: NodePosition | null;
  afterPositions: NodePosition[];
  // Flowing silk Z-ribbon geometry (zero dashes — pure layered satin ribbons!)
  ribbonSamples: RibbonSample[];
  mainRibbonPolygon: Vec2[];
  backRibbonPolygon: Vec2[];
  innerSheenPolygon: Vec2[];
  accentRibbonPolygon: Vec2[];
  topRimPoints: Vec2[];
  bottomRimPoints: Vec2[];
}

interface CubicSegment {
  p0: Vec2;
  p1: Vec2;
  p2: Vec2;
  p3: Vec2;
}

function evalCubic(seg: CubicSegment, t: number): Vec2 {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * seg.p0.x + 3 * uu * t * seg.p1.x + 3 * u * tt * seg.p2.x + ttt * seg.p3.x,
    y: uuu * seg.p0.y + 3 * uu * t * seg.p1.y + 3 * u * tt * seg.p2.y + ttt * seg.p3.y,
  };
}

/**
 * Deterministic organic chaos profiles for staggered visual tension.
 * Middle indices gracefully arch away from the colossal center hero to frame it dramatically.
 */
const TOP_STAGGER_Y = [0.62, -0.18, 0.22, -0.52, -0.34, 0.42, -0.16];
const TOP_JITTER_X = [-0.04, 0.06, -0.08, 0.02, 0.08, 0.05, 0.04];
const TOP_SCALE_VAR = [0.98, 1.12, 0.94, 0.92, 0.95, 1.14, 0.98];
const TOP_TILT_DEG = [-3.4, 2.5, -2.0, 2.2, -2.4, 3.2, -2.2];

const BOT_STAGGER_Y = [-0.36, 0.28, -0.14, 0.52, 0.36, -0.34, 0.22];
const BOT_JITTER_X = [-0.03, -0.06, -0.07, -0.02, 0.08, -0.05, 0.03];
const BOT_SCALE_VAR = [0.99, 1.12, 0.95, 0.92, 0.95, 1.11, 0.98];
const BOT_TILT_DEG = [2.8, -3.1, 2.0, -2.2, 2.8, -2.3, 3.2];

function sampleRibbonSegments(
  segments: CubicSegment[],
  samplesPerSeg: number,
  baseHalfWidth: number
): RibbonSample[] {
  const rawPts: Vec2[] = [];
  for (let s = 0; s < segments.length; s++) {
    const startIdx = s === 0 ? 0 : 1;
    for (let i = startIdx; i <= samplesPerSeg; i++) {
      rawPts.push(evalCubic(segments[s], i / samplesPerSeg));
    }
  }

  const total = rawPts.length;
  const samples: RibbonSample[] = [];

  for (let i = 0; i < total; i++) {
    const prev = rawPts[Math.max(0, i - 1)];
    const next = rawPts[Math.min(total - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    const nx = -dy;
    const ny = dx;
    const t = total > 1 ? i / (total - 1) : 0;

    // Dramatic silk ribbon width modulation:
    // Tapers gracefully at ends, swells dramatically around the sweeping Z-turns and center hero
    const endTaper = Math.sin(Math.pow(t, 0.85) * Math.PI);
    const waveSwell = 0.72 + 0.38 * Math.sin(t * Math.PI * 5 - 0.6);
    const centerBoost = 1 + 0.48 * Math.exp(-Math.pow((t - 0.5) / 0.14, 2));
    const halfWidth = baseHalfWidth * (0.28 + 0.72 * Math.pow(endTaper, 0.35)) * waveSwell * centerBoost;

    samples.push({
      x: rawPts[i].x,
      y: rawPts[i].y,
      nx,
      ny,
      tx: dx,
      ty: dy,
      t,
      halfWidth,
    });
  }

  return samples;
}

function buildRibbonPolygon(
  samples: RibbonSample[],
  widthScale = 1,
  offsetX = 0,
  offsetY = 0
): Vec2[] {
  const leftEdge: Vec2[] = [];
  const rightEdge: Vec2[] = [];

  for (const s of samples) {
    const hw = s.halfWidth * widthScale;
    leftEdge.push({
      x: s.x + s.nx * hw + offsetX,
      y: s.y + s.ny * hw + offsetY,
    });
    rightEdge.push({
      x: s.x - s.nx * hw + offsetX,
      y: s.y - s.ny * hw + offsetY,
    });
  }

  return [...leftEdge, ...rightEdge.reverse()];
}

export function estimateTextWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    // CJK / full-width characters take ~1.02em; ASCII / digits / punctuation take ~0.58em
    units += /[\u3000-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch) ? 1.04 : 0.58;
  }
  return units * fontSize;
}

export function polygonToSvgPath(pts: Vec2[]): string {
  if (pts.length === 0) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
  }
  return `${d} Z`;
}

export function polylineToSvgPath(pts: Vec2[]): string {
  if (pts.length === 0) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
  }
  return d;
}

/**
 * Dynamic Ribbon Z-Timeline Coordinate Engine:
 * - Organic flowing silk-ribbon S/Z spline instead of a rigid straight polyline
 * - Staggered, energetic node placement with controlled chaos & layered depth scales
 * - Commanding, oversized Center Hero node for the birthday friend with generous breathing room
 */
export function computeZTimelineLayout(
  width: number,
  height: number,
  allNodes: TimelineNode[],
  avatarScale = 1.0,
  chaosLevel = 1.0
): ZTimelineLayout {
  const beforeNodes = allNodes.filter((n) => n.role === 'before');
  const centerNode = allNodes.find((n) => n.role === 'center') ?? null;
  const afterNodes = allNodes.filter((n) => n.role === 'after');

  const padX = Math.max(width * 0.082, Math.min(width, height) * 0.1);
  const leftX = padX;
  const rightX = width - padX;
  const usableW = Math.max(120, rightX - leftX);

  const topY = height * 0.175;
  const centerY = height * 0.475;
  const bottomY = height * 0.802;

  const maxRowCount = Math.max(beforeNodes.length, afterNodes.length, 1);
  const horizStep = maxRowCount > 1 ? usableW / (maxRowCount - 1) : usableW;

  const maxByWidth = horizStep * 0.33;
  const maxByHeight = height * 0.056;
  const clampedScale = Math.max(0.72, Math.min(1.24, avatarScale));
  const baseRadius = Math.min(maxByWidth, maxByHeight) * clampedScale;

  // Colossal centerpiece friend hero: ~3.3x diameter (~10x area) of surrounding nodes
  const centerRadius = Math.min(
    baseRadius * 3.4,
    height * 0.188 * clampedScale,
    width * 0.14
  );

  const chaos = Math.max(0, Math.min(1.4, chaosLevel));
  const staggerAmpY = Math.min(height * 0.052, baseRadius * 0.95) * chaos;
  const jitterAmpX = Math.min(horizStep * 0.15, baseRadius * 0.48) * chaos;

  const mapDynamicRow = (
    rowNodes: TimelineNode[],
    baseY: number,
    isTop: boolean
  ): NodePosition[] => {
    const count = rowNodes.length;
    const yProfile = isTop ? TOP_STAGGER_Y : BOT_STAGGER_Y;
    const xProfile = isTop ? TOP_JITTER_X : BOT_JITTER_X;
    const scaleProfile = isTop ? TOP_SCALE_VAR : BOT_SCALE_VAR;
    const tiltProfile = isTop ? TOP_TILT_DEG : BOT_TILT_DEG;

    return rowNodes.map((node, idx) => {
      const t = count <= 1 ? 0.5 : idx / (count - 1);
      const profileIdx = idx % yProfile.length;

      // Gently part nodes directly above/below the giant hero outward for dramatic framing
      const signedFromCenter = (t - 0.5) * 2; // -1..+1
      const distFromCenter = Math.abs(signedFromCenter); // 0 at center, 1 at edges
      const centerInfluence = Math.exp(-Math.pow(distFromCenter / 0.38, 2));

      const xRaw =
        leftX +
        t * usableW +
        xProfile[profileIdx] * jitterAmpX * 2.2 +
        Math.sign(signedFromCenter) * centerInfluence * horizStep * 0.14;
      const x = Math.max(padX * 0.82, Math.min(width - padX * 0.82, xRaw));

      // Strong arch away from the colossal center hero so middle nodes frame it cleanly
      const heroArc = centerInfluence * height * (isTop ? -0.056 : 0.052);

      const yRaw = baseY + yProfile[profileIdx] * staggerAmpY + heroArc;
      const minSafeY = isTop ? height * 0.128 : height * 0.725;
      const maxSafeY = isTop ? height * 0.255 : height * 0.848;
      const y = Math.max(minSafeY, Math.min(maxSafeY, yRaw));

      const depthScale = 1 + (scaleProfile[profileIdx] - 1) * chaos;
      const radius = baseRadius * depthScale;
      const tiltDeg = tiltProfile[profileIdx] * chaos;
      const zOrder = depthScale >= 1.02 ? 1 : 0;

      const fontSizeName = Math.max(17, Math.min(22, radius * 0.435));
      const fontSizeDate = Math.max(13, Math.min(16, radius * 0.305));
      const fontSizeSeries = Math.max(12.5, Math.min(15.5, radius * 0.295));

      // Dock nameplate snugly across bottom rim of avatar so big bold text + split date/series pill stay compact and punchy
      const nameY = y + radius + fontSizeName * 0.62;
      const dateY = nameY + fontSizeName * 0.78 + fontSizeDate * 0.72;
      const seriesY = dateY;

      return {
        node,
        x,
        y,
        radius,
        depthScale,
        tiltDeg,
        zOrder,
        nameY,
        dateY,
        seriesY,
        fontSizeName,
        fontSizeDate,
        fontSizeSeries,
      };
    });
  };

  const beforePositions = mapDynamicRow(beforeNodes, topY, true);
  const afterPositions = mapDynamicRow(afterNodes, bottomY, false);

  let centerPosition: NodePosition | null = null;
  if (centerNode) {
    const cNameSize = Math.max(22, centerRadius * 0.255);
    const cDateSize = Math.max(17, centerRadius * 0.19);
    const cSeriesSize = Math.max(17, centerRadius * 0.18);
    // Dock oversized hero nameplate right across the bottom rim of the colossal circle (magazine-cover lockup!)
    const cNameY = centerY + centerRadius * 0.84;
    const cDateY = cNameY + cNameSize * 0.96;
    const cSeriesY = cDateY + cDateSize * 1.38;

    centerPosition = {
      node: centerNode,
      x: width * 0.5,
      y: centerY,
      radius: centerRadius,
      depthScale: 3.3,
      tiltDeg: -1.8 * chaos,
      zOrder: 2,
      nameY: cNameY,
      dateY: cDateY,
      seriesY: cSeriesY,
      fontSizeName: cNameSize,
      fontSizeDate: cDateSize,
      fontSizeSeries: cSeriesSize,
    };
  }

  // === BUILD FLOWING SILK Z-RIBBON SPLINE ===
  const bFirst = beforePositions[0] ?? { x: leftX, y: topY };
  const bMid = beforePositions[Math.floor(beforePositions.length / 2)] ?? {
    x: width * 0.5,
    y: topY - height * 0.02,
  };
  const bLast = beforePositions[beforePositions.length - 1] ?? { x: rightX, y: topY };

  const aFirst = afterPositions[0] ?? { x: leftX, y: bottomY };
  const aMid = afterPositions[Math.floor(afterPositions.length / 2)] ?? {
    x: width * 0.5,
    y: bottomY + height * 0.02,
  };
  const aLast = afterPositions[afterPositions.length - 1] ?? { x: rightX, y: bottomY };

  const cX = width * 0.5;
  const cY = centerY;

  // Dramatic flowing Z-ribbon made of 6 smooth C1-continuous cubic Bezier curves:
  // 1. Entry flourish -> Top-left swoop
  // 2. Top-left -> Top-right undulating wave
  // 3. Top-right sweeping hairpin ribbon loop -> diving toward Center Hero
  // 4. Center Hero sweeping slash -> Bottom-left hairpin ribbon loop
  // 5. Bottom-left -> Bottom-right undulating wave
  // 6. Exit ribbon tail flourish
  const ribbonSegments: CubicSegment[] = [
    // Seg 1: Left entry -> Top mid-wave
    {
      p0: { x: Math.max(18, bFirst.x - width * 0.065), y: bFirst.y + height * 0.045 },
      p1: { x: bFirst.x + width * 0.04, y: bFirst.y - height * 0.055 },
      p2: { x: bMid.x - width * 0.12, y: bMid.y + height * 0.045 },
      p3: { x: bMid.x, y: bMid.y - height * 0.01 },
    },
    // Seg 2: Top mid-wave -> Top right peak
    {
      p0: { x: bMid.x, y: bMid.y - height * 0.01 },
      p1: { x: bMid.x + width * 0.14, y: bMid.y - height * 0.06 },
      p2: { x: bLast.x - width * 0.06, y: bLast.y + height * 0.05 },
      p3: { x: bLast.x + width * 0.025, y: bLast.y + height * 0.005 },
    },
    // Seg 3: Dramatic sweeping right Z-ribbon turn -> diving straight through Center Hero
    {
      p0: { x: bLast.x + width * 0.025, y: bLast.y + height * 0.005 },
      p1: { x: Math.min(width - 14, bLast.x + width * 0.115), y: bLast.y + height * 0.02 },
      p2: { x: cX + width * 0.24, y: cY - height * 0.16 },
      p3: { x: cX, y: cY },
    },
    // Seg 4: Center Hero slash -> sweeping bottom-left hairpin turn
    {
      p0: { x: cX, y: cY },
      p1: { x: cX - width * 0.24, y: cY + height * 0.16 },
      p2: { x: Math.max(14, aFirst.x - width * 0.115), y: aFirst.y - height * 0.025 },
      p3: { x: aFirst.x - width * 0.02, y: aFirst.y + height * 0.008 },
    },
    // Seg 5: Bottom-left -> Bottom mid-wave
    {
      p0: { x: aFirst.x - width * 0.02, y: aFirst.y + height * 0.008 },
      p1: { x: aFirst.x + width * 0.08, y: aFirst.y + height * 0.055 },
      p2: { x: aMid.x - width * 0.13, y: aMid.y - height * 0.05 },
      p3: { x: aMid.x, y: aMid.y + height * 0.015 },
    },
    // Seg 6: Bottom mid-wave -> Right exit flourish
    {
      p0: { x: aMid.x, y: aMid.y + height * 0.015 },
      p1: { x: aMid.x + width * 0.14, y: aMid.y + height * 0.06 },
      p2: { x: aLast.x - width * 0.05, y: aLast.y - height * 0.05 },
      p3: { x: Math.min(width - 18, aLast.x + width * 0.068), y: aLast.y - height * 0.042 },
    },
  ];

  const baseHalfWidth = Math.max(12, Math.min(width, height) * 0.025);
  const ribbonSamples = sampleRibbonSegments(ribbonSegments, 34, baseHalfWidth);
  const mainRibbonPolygon = buildRibbonPolygon(ribbonSamples, 1.0, 0, 0);
  const backRibbonPolygon = buildRibbonPolygon(
    ribbonSamples,
    1.16,
    baseHalfWidth * 0.38,
    baseHalfWidth * 0.68
  );

  // Smooth satin specular highlight band shifted slightly toward top-left light source
  const sheenLeft: Vec2[] = [];
  const sheenRight: Vec2[] = [];
  const topRimPoints: Vec2[] = [];
  const bottomRimPoints: Vec2[] = [];

  for (const s of ribbonSamples) {
    const centerShift = -s.halfWidth * 0.24;
    const sheenHalf = s.halfWidth * 0.28;
    sheenLeft.push({
      x: s.x + s.nx * (centerShift - sheenHalf),
      y: s.y + s.ny * (centerShift - sheenHalf),
    });
    sheenRight.push({
      x: s.x + s.nx * (centerShift + sheenHalf),
      y: s.y + s.ny * (centerShift + sheenHalf),
    });
    topRimPoints.push({
      x: s.x + s.nx * s.halfWidth * 0.96,
      y: s.y + s.ny * s.halfWidth * 0.96,
    });
    bottomRimPoints.push({
      x: s.x - s.nx * s.halfWidth * 0.96,
      y: s.y - s.ny * s.halfWidth * 0.96,
    });
  }
  const innerSheenPolygon = [...sheenLeft, ...sheenRight.reverse()];

  // Continuous tapered secondary silk streamer weaving gracefully around the main ribbon (no dashes!)
  const streamerLeft: Vec2[] = [];
  const streamerRight: Vec2[] = [];
  for (const s of ribbonSamples) {
    const weaveAmp = s.halfWidth * 1.42;
    const wave = Math.sin(s.t * Math.PI * 7.5 + 0.4) * weaveAmp;
    const cx = s.x + s.nx * wave;
    const cy = s.y + s.ny * wave;
    const taper = Math.sin(s.t * Math.PI);
    const shw = Math.max(0.8, baseHalfWidth * 0.24 * Math.pow(taper, 0.55));
    streamerLeft.push({ x: cx + s.nx * shw, y: cy + s.ny * shw });
    streamerRight.push({ x: cx - s.nx * shw, y: cy - s.ny * shw });
  }
  const accentRibbonPolygon = [...streamerLeft, ...streamerRight.reverse()];

  const nodes: NodePosition[] = [
    ...beforePositions,
    ...(centerPosition ? [centerPosition] : []),
    ...afterPositions,
  ];

  return {
    width,
    height,
    topY,
    centerY,
    bottomY,
    leftX,
    rightX,
    baseRadius,
    centerRadius,
    nodes,
    beforePositions,
    centerPosition,
    afterPositions,
    ribbonSamples,
    mainRibbonPolygon,
    backRibbonPolygon,
    innerSheenPolygon,
    accentRibbonPolygon,
    topRimPoints,
    bottomRimPoints,
  };
}
