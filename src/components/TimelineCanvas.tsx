import React, { useMemo } from 'react';
import { THEME_MAP } from '../data/animeBirthdays';
import type {
  CanvasSizeConfig,
  DisplayOptions,
  ThemeId,
  TimelineNode,
} from '../types/timeline';
import { computeExportPixels, formatDateLabel, formatMonthEn } from '../utils/dates';
import {
  computeZTimelineLayout,
  estimateTextWidth,
  polygonToSvgPath,
  polylineToSvgPath,
  type NodePosition,
} from '../utils/timelineLayout';

interface TimelineCanvasProps {
  nodes: TimelineNode[];
  targetMonth: number;
  targetDay: number;
  themeId: ThemeId;
  canvasSize: CanvasSizeConfig;
  display: DisplayOptions;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  zoomPercent: number;
  viewportWidth: number;
  viewportHeight: number;
}

export const TimelineCanvas: React.FC<TimelineCanvasProps> = ({
  nodes,
  targetMonth,
  targetDay,
  themeId,
  canvasSize,
  display,
  selectedNodeId,
  onSelectNode,
  zoomPercent,
  viewportWidth,
  viewportHeight,
}) => {
  const theme = THEME_MAP[themeId];
  const { aspectRatio } = useMemo(
    () => computeExportPixels(canvasSize.unit, canvasSize.width, canvasSize.height, canvasSize.dpi),
    [canvasSize]
  );

  const virtualW = 1800;
  const virtualH = Math.max(
    540,
    Math.min(2600, Math.round(virtualW / Math.max(0.45, Math.min(4.0, aspectRatio))))
  );

  const chaosLevel = display.chaosLevel ?? 1.0;

  const layout = useMemo(
    () => computeZTimelineLayout(virtualW, virtualH, nodes, display.avatarScale, chaosLevel),
    [virtualW, virtualH, nodes, display.avatarScale, chaosLevel]
  );

  const fitDimensions = useMemo(() => {
    const availW = Math.max(300, viewportWidth - 40);
    const availH = Math.max(240, viewportHeight - 40);
    let renderW = availW;
    let renderH = renderW / aspectRatio;
    if (renderH > availH) {
      renderH = availH;
      renderW = renderH * aspectRatio;
    }
    const scale = zoomPercent / 100;
    return {
      width: Math.round(renderW * scale),
      height: Math.round(renderH * scale),
    };
  }, [viewportWidth, viewportHeight, aspectRatio, zoomPercent]);

  const mainRibbonD = useMemo(
    () => polygonToSvgPath(layout.mainRibbonPolygon),
    [layout.mainRibbonPolygon]
  );
  const backRibbonD = useMemo(
    () => polygonToSvgPath(layout.backRibbonPolygon),
    [layout.backRibbonPolygon]
  );
  const innerSheenD = useMemo(
    () => polygonToSvgPath(layout.innerSheenPolygon),
    [layout.innerSheenPolygon]
  );
  const accentRibbonD = useMemo(
    () => polygonToSvgPath(layout.accentRibbonPolygon),
    [layout.accentRibbonPolygon]
  );
  const topRimD = useMemo(
    () => polylineToSvgPath(layout.topRimPoints),
    [layout.topRimPoints]
  );
  const bottomRimD = useMemo(
    () => polylineToSvgPath(layout.bottomRimPoints),
    [layout.bottomRimPoints]
  );

  const bleedPxX = useMemo(() => {
    if (!canvasSize.showBleedGuide || canvasSize.unit !== 'mm') return 0;
    return (canvasSize.bleedMm / Math.max(10, canvasSize.width)) * virtualW;
  }, [canvasSize, virtualW]);

  const bleedPxY = useMemo(() => {
    if (!canvasSize.showBleedGuide || canvasSize.unit !== 'mm') return 0;
    return (canvasSize.bleedMm / Math.max(10, canvasSize.height)) * virtualH;
  }, [canvasSize, virtualH]);

  const targetDateStr = formatDateLabel(targetMonth, targetDay);
  const beforeRange =
    layout.beforePositions.length > 0
      ? `${layout.beforePositions[0].node.dateLabel}–${layout.beforePositions[layout.beforePositions.length - 1].node.dateLabel}`
      : '';
  const afterRange =
    layout.afterPositions.length > 0
      ? `${layout.afterPositions[0].node.dateLabel}–${layout.afterPositions[layout.afterPositions.length - 1].node.dateLabel}`
      : '';

  const nonCenterNodes = useMemo(
    () => [...layout.beforePositions, ...layout.afterPositions],
    [layout.beforePositions, layout.afterPositions]
  );
  const bgLayerNodes = useMemo(() => nonCenterNodes.filter((p) => p.zOrder === 0), [nonCenterNodes]);
  const fgLayerNodes = useMemo(() => nonCenterNodes.filter((p) => p.zOrder >= 1), [nonCenterNodes]);

  const renderNode = (pos: NodePosition) => {
    const { node, x, y, radius, tiltDeg } = pos;
    const isCenter = node.role === 'center';
    const isSelected = selectedNodeId === node.id;
    const clipId = `avatar-clip-${node.id}`;
    const ringAccent = isCenter ? theme.centerBorder : node.accentColor || theme.accent;
    const initials = (node.name || '?').slice(0, 2);

    const imgW = radius * 2 * node.avatarCrop.zoom;
    const imgH = radius * 2 * node.avatarCrop.zoom;
    const imgX = x - imgW / 2 + (node.avatarCrop.offsetX / 100) * radius * 2;
    const imgY = y - imgH / 2 + (node.avatarCrop.offsetY / 100) * radius * 2;

    const nameTextW = estimateTextWidth(node.name, pos.fontSizeName);
    const namePlateW = isCenter
      ? Math.max(radius * 1.55, nameTextW + 52)
      : Math.max(radius * 2.25, Math.min(228, nameTextW + 38));
    const namePlateH = pos.fontSizeName * (isCenter ? 1.44 : 1.52);

    const seriesLabel =
      !isCenter && display.showSeriesTag && node.series
        ? node.series.length > 10
          ? `${node.series.slice(0, 9)}…`
          : node.series
        : '';

    const datePlateW = isCenter
      ? Math.max(radius * 0.95, pos.fontSizeDate * 4.8)
      : Math.max(58, estimateTextWidth(node.dateLabel, pos.fontSizeDate) + 18);
    const datePlateH = pos.fontSizeDate * (isCenter ? 1.44 : 1.62);

    const seriesPillW = seriesLabel
      ? Math.max(66, Math.min(150, estimateTextWidth(seriesLabel, pos.fontSizeSeries) + 22))
      : 0;
    const splitTotalW = seriesLabel ? datePlateW + seriesPillW : datePlateW;

    // Prominent blessing banner sizing for colossal center hero
    const blessingText = (node.series || '').trim();
    const blessingPlateW = Math.max(
      radius * 2.35,
      Math.min(virtualW * 0.48, estimateTextWidth(`✦ ${blessingText} ✦`, pos.fontSizeSeries) + 54)
    );
    const blessingPlateH = pos.fontSizeSeries * 1.78;

    return (
      <g
        key={node.id}
        className="canvas-node-hitbox"
        onClick={() => onSelectNode(node.id)}
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx={x} cy={y} r={radius - 2} />
          </clipPath>
        </defs>

        {/* === CENTER HERO SPECIAL MULTILAYER ACG FRAMING === */}
        {isCenter && (
          <g>
            {/* Dynamic Radial Energy Burst / Spotlight Halo */}
            <circle
              cx={x}
              cy={y}
              r={radius + 42}
              fill={`url(#hero-glow-${themeId})`}
              opacity={0.9}
            />

            {/* Tilted Holographic Orbit Rings (Depth Layering) */}
            <ellipse
              cx={x}
              cy={y}
              rx={radius + 54}
              ry={radius * 0.48}
              transform={`rotate(-18 ${x} ${y})`}
              fill="none"
              stroke={theme.accent}
              strokeWidth={themeId === 'pop-manga' ? 3.5 : 2.6}
              strokeDasharray={themeId === 'blue-archive' ? '34 10 8 10' : '24 10 6 10'}
              opacity={0.92}
            />
            <ellipse
              cx={x}
              cy={y}
              rx={radius + 46}
              ry={radius * 0.42}
              transform={`rotate(14 ${x} ${y})`}
              fill="none"
              stroke={theme.accentSecondary}
              strokeWidth={2.2}
              strokeDasharray="14 12"
              opacity={0.82}
            />

            {/* Outer Tech Ring */}
            <circle
              cx={x}
              cy={y}
              r={radius + 17}
              fill="none"
              stroke={theme.accent}
              strokeWidth={themeId === 'pop-manga' ? 3.5 : 2.5}
              strokeDasharray="22 9 5 9"
              opacity={0.95}
            />

            {/* Flanking Dynamic Kinetic Ribbon Wings */}
            <g transform={`rotate(-3 ${x} ${y})`}>
              {themeId === 'pop-manga' && (
                <polygon
                  points={`${x - radius - 208},${y - 16} ${x - radius - 18},${y - 16} ${x - radius - 36},${y + 22} ${x - radius - 226},${y + 22}`}
                  fill="#111114"
                />
              )}
              <polygon
                points={`${x - radius - 214},${y - 21} ${x - radius - 24},${y - 21} ${x - radius - 42},${y + 17} ${x - radius - 232},${y + 17}`}
                fill={theme.accent}
                stroke={themeId === 'pop-manga' ? '#111114' : 'none'}
                strokeWidth={themeId === 'pop-manga' ? 2.8 : 0}
              />
              <text
                x={x - radius - 128}
                y={y + 6}
                textAnchor="middle"
                fill={theme.textOnAccent}
                fontFamily="Chakra Petch, Noto Sans SC, sans-serif"
                fontWeight="800"
                fontSize={Math.max(18, radius * 0.145)}
                letterSpacing="2.4"
              >
                ★ BIRTHDAY
              </text>

              {themeId === 'pop-manga' && (
                <polygon
                  points={`${x + radius + 42},${y - 16} ${x + radius + 232},${y - 16} ${x + radius + 214},${y + 22} ${x + radius + 24},${y + 22}`}
                  fill="#111114"
                />
              )}
              <polygon
                points={`${x + radius + 36},${y - 21} ${x + radius + 226},${y - 21} ${x + radius + 208},${y + 17} ${x + radius + 18},${y + 17}`}
                fill={theme.accentSecondary}
                stroke={themeId === 'pop-manga' ? '#111114' : 'none'}
                strokeWidth={themeId === 'pop-manga' ? 2.8 : 0}
              />
              <text
                x={x + radius + 124}
                y={y + 6}
                textAnchor="middle"
                fill="#FFFFFF"
                fontFamily="Chakra Petch, Noto Sans SC, sans-serif"
                fontWeight="800"
                fontSize={Math.max(18, radius * 0.145)}
                letterSpacing="2.4"
              >
                {formatMonthEn(targetMonth)} {String(targetDay).padStart(2, '0')} ★
              </text>
            </g>

            {/* Sparkle Star Accents around Hero */}
            <path
              d={`M ${x - radius - 28} ${y - radius + 6} l 5 -12 l 5 12 l 12 5 l -12 5 l -5 12 l -5 -12 l -12 -5 Z`}
              fill={theme.accent}
            />
            <path
              d={`M ${x + radius + 24} ${y - radius + 18} l 4 -9 l 4 9 l 9 4 l -9 4 l -4 9 l -4 -9 l -9 -4 Z`}
              fill={theme.accentSecondary}
            />
          </g>
        )}

        {/* Depth Drop Shadow for Non-Pop & Hard Comic Shadow for Pop-Manga */}
        {themeId === 'pop-manga' ? (
          <circle
            cx={x + (isCenter ? 9 : 6)}
            cy={y + (isCenter ? 9 : 6)}
            r={radius + (isCenter ? 7 : 4)}
            fill="#111114"
          />
        ) : (
          <circle
            cx={x + (isCenter ? 6 : 4)}
            cy={y + (isCenter ? 10 : 7)}
            r={radius + (isCenter ? 6 : 4)}
            fill={theme.isDark ? 'rgba(0,0,0,0.52)' : 'rgba(19,33,60,0.16)'}
          />
        )}

        {/* Outer Frame / Accent Ring */}
        <circle
          cx={x}
          cy={y}
          r={radius + (isCenter ? 8 : 5)}
          fill={theme.bg}
          stroke={isSelected ? '#FFFFFF' : ringAccent}
          strokeWidth={isCenter ? 5.5 : themeId === 'pop-manga' ? 3.5 : 3.2}
        />

        {/* Dynamic Dashed Outer Halo Ring */}
        {themeId !== 'pop-manga' && (
          <circle
            cx={x}
            cy={y}
            r={radius + (isCenter ? 13 : 9.5)}
            fill="none"
            stroke={ringAccent}
            strokeWidth={isCenter ? 1.8 : 1.3}
            strokeDasharray={isCenter ? '18 7' : '9 7'}
            opacity={isSelected ? 1 : 0.68}
          />
        )}

        {/* Selected Editor Reticle */}
        {isSelected && (
          <circle
            cx={x}
            cy={y}
            r={radius + (isCenter ? 24 : 15)}
            fill="none"
            stroke={theme.accent}
            strokeWidth={2.6}
            strokeDasharray="10 6"
          />
        )}

        {/* Avatar Circle Backdrop (100% opaque so background ribbon never bleeds through placeholder) */}
        <circle cx={x} cy={y} r={radius + 1} fill={theme.bg} />
        <circle cx={x} cy={y} r={radius - 1} fill={theme.surface} />

        {node.avatarUrl ? (
          <image
            href={node.avatarUrl}
            x={imgX}
            y={imgY}
            width={imgW}
            height={imgH}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clipId})`}
          />
        ) : (
          <g clipPath={`url(#${clipId})`}>
            <rect
              x={x - radius}
              y={y - radius}
              width={radius * 2}
              height={radius * 2}
              fill={theme.bgSecondary}
            />
            <line
              x1={x - radius}
              y1={y + radius}
              x2={x + radius}
              y2={y - radius}
              stroke={ringAccent}
              strokeWidth={2.5}
              opacity={0.3}
            />
            <text
              x={x}
              y={y + radius * 0.14}
              textAnchor="middle"
              fill={ringAccent}
              fontFamily="Noto Sans SC, Chakra Petch, sans-serif"
              fontWeight="900"
              fontSize={radius * 0.54}
            >
              {initials}
            </text>
            {isCenter && (
              <text
                x={x}
                y={y + radius * 0.48}
                textAnchor="middle"
                fill={theme.textSecondary}
                fontFamily="Noto Sans SC, sans-serif"
                fontWeight="700"
                fontSize={Math.max(11, radius * 0.155)}
              >
                点击上传寿星头像
              </text>
            )}
          </g>
        )}

        {/* Crisp Inner Rim */}
        <circle
          cx={x}
          cy={y}
          r={radius - 1}
          fill="none"
          stroke={themeId === 'pop-manga' ? '#111114' : 'rgba(255,255,255,0.26)'}
          strokeWidth={themeId === 'pop-manga' ? 2.6 : 1.3}
        />

        {/* === REDESIGNED HIGH-LEGIBILITY ACG CHARACTER PLACARD (NAME -> SPLIT DATE + ANIME SERIES) === */}
        <g transform={`rotate(${tiltDeg.toFixed(2)} ${x} ${pos.nameY})`}>
          {isCenter ? (
            <>
              {/* Center Hero Oversized Name Plate */}
              {themeId === 'pop-manga' && (
                <rect
                  x={x - namePlateW / 2 + 4}
                  y={pos.nameY - namePlateH * 0.72 + 4}
                  width={namePlateW}
                  height={namePlateH}
                  rx={4}
                  fill="#111114"
                />
              )}
              <rect
                x={x - namePlateW / 2}
                y={pos.nameY - namePlateH * 0.72}
                width={namePlateW}
                height={namePlateH}
                rx={themeId === 'zzz' ? 3 : 6}
                fill={theme.accent}
                stroke={themeId === 'pop-manga' ? '#111114' : theme.accent}
                strokeWidth={themeId === 'pop-manga' ? 2.4 : 2}
              />
              <text
                x={x}
                y={pos.nameY + pos.fontSizeName * 0.16}
                textAnchor="middle"
                fill={theme.textOnAccent}
                fontFamily="Noto Sans SC, Chakra Petch, sans-serif"
                fontWeight="900"
                fontSize={pos.fontSizeName}
              >
                {node.name}
              </text>

              {/* Center Hero Date Stamp */}
              <polygon
                points={`${x - datePlateW / 2 + 6},${pos.dateY - datePlateH * 0.68} ${x + datePlateW / 2},${pos.dateY - datePlateH * 0.68} ${x + datePlateW / 2 - 6},${pos.dateY + datePlateH * 0.34} ${x - datePlateW / 2},${pos.dateY + datePlateH * 0.34}`}
                fill={theme.accentSecondary}
                stroke={themeId === 'pop-manga' ? '#111114' : 'none'}
                strokeWidth={2}
              />
              <text
                x={x}
                y={pos.dateY + pos.fontSizeDate * 0.08}
                textAnchor="middle"
                fill="#FFFFFF"
                fontFamily="JetBrains Mono, Chakra Petch, monospace"
                fontWeight="800"
                fontSize={pos.fontSizeDate}
                letterSpacing="1"
              >
                {node.dateLabel}
              </text>

              {/* Center Hero SUPER EYE-CATCHING BLESSING BANNER */}
              {blessingText && (
                <g>
                  {themeId === 'pop-manga' ? (
                    <polygon
                      points={`${x - blessingPlateW / 2 + 13},${pos.seriesY - blessingPlateH * 0.62 + 4} ${x + blessingPlateW / 2 + 4},${pos.seriesY - blessingPlateH * 0.62 + 4} ${x + blessingPlateW / 2 - 9},${pos.seriesY + blessingPlateH * 0.38 + 4} ${x - blessingPlateW / 2 + 4},${pos.seriesY + blessingPlateH * 0.38 + 4}`}
                      fill="#111114"
                    />
                  ) : (
                    <polygon
                      points={`${x - blessingPlateW / 2 + 12},${pos.seriesY - blessingPlateH * 0.62 + 3} ${x + blessingPlateW / 2 + 3},${pos.seriesY - blessingPlateH * 0.62 + 3} ${x + blessingPlateW / 2 - 10},${pos.seriesY + blessingPlateH * 0.38 + 3} ${x - blessingPlateW / 2 + 3},${pos.seriesY + blessingPlateH * 0.38 + 3}`}
                      fill={theme.accentSecondary}
                      opacity={0.78}
                    />
                  )}
                  <polygon
                    points={`${x - blessingPlateW / 2 + 10},${pos.seriesY - blessingPlateH * 0.64} ${x + blessingPlateW / 2},${pos.seriesY - blessingPlateH * 0.64} ${x + blessingPlateW / 2 - 10},${pos.seriesY + blessingPlateH * 0.36} ${x - blessingPlateW / 2},${pos.seriesY + blessingPlateH * 0.36}`}
                    fill={
                      themeId === 'zzz'
                        ? '#141722'
                        : themeId === 'blue-archive'
                        ? '#13213C'
                        : '#2541FF'
                    }
                    stroke={themeId === 'pop-manga' ? '#111114' : theme.accent}
                    strokeWidth={themeId === 'pop-manga' ? 2.6 : 2.2}
                  />
                  <text
                    x={x}
                    y={pos.seriesY + pos.fontSizeSeries * 0.08}
                    textAnchor="middle"
                    fill={themeId === 'zzz' ? theme.accent : '#FFFFFF'}
                    fontFamily="Chakra Petch, Noto Sans SC, sans-serif"
                    fontWeight="900"
                    fontSize={pos.fontSizeSeries}
                    letterSpacing="1.8"
                  >
                    ✦ {blessingText} ✦
                  </text>
                </g>
              )}
            </>
          ) : (
            <>
              {/* Character Node: Bold Chamfered Nameplate with Character-Color Neon Slash */}
              {(() => {
                const npLeft = x - namePlateW / 2;
                const npTop = pos.nameY - namePlateH * 0.66;
                const npRight = x + namePlateW / 2;
                const npBot = npTop + namePlateH;
                const cut = themeId === 'blue-archive' ? 6 : 8;
                const platePts = `${npLeft + cut},${npTop} ${npRight},${npTop} ${npRight - cut},${npBot} ${npLeft},${npBot}`;
                const shadowPts = `${npLeft + cut + 4},${npTop + 4} ${npRight + 4},${npTop + 4} ${npRight - cut + 4},${npBot + 4} ${npLeft + 4},${npBot + 4}`;
                const slashPts = `${npLeft + cut},${npTop} ${npLeft + cut + 7},${npTop} ${npLeft + 7},${npBot} ${npLeft},${npBot}`;

                return (
                  <g>
                    <polygon
                      points={shadowPts}
                      fill={
                        themeId === 'pop-manga'
                          ? '#111114'
                          : theme.isDark
                          ? 'rgba(0,0,0,0.68)'
                          : 'rgba(19,33,60,0.18)'
                      }
                    />
                    <polygon
                      points={platePts}
                      fill={themeId === 'zzz' ? '#11141D' : '#FFFFFF'}
                      stroke={themeId === 'pop-manga' ? '#111114' : ringAccent}
                      strokeWidth={themeId === 'pop-manga' ? 2.4 : 1.9}
                    />
                    <polygon points={slashPts} fill={ringAccent} />
                    <text
                      x={x + 3}
                      y={npTop + namePlateH * 0.7}
                      textAnchor="middle"
                      fill={themeId === 'zzz' ? '#FFFFFF' : '#111622'}
                      fontFamily="Noto Sans SC, Chakra Petch, sans-serif"
                      fontWeight="900"
                      fontSize={pos.fontSizeName}
                      letterSpacing="0.5"
                    >
                      {node.name}
                    </text>
                  </g>
                );
              })()}

              {/* Character Node: High-Contrast Split Ticket Pill ([ Date | Anime Series ]) */}
              {(() => {
                const totalLeft = x - splitTotalW / 2;
                const pillTop = pos.dateY - datePlateH * 0.64;
                const pillBot = pillTop + datePlateH;
                const splitX = totalLeft + datePlateW;
                const totalRight = totalLeft + splitTotalW;
                const skew = 5;

                const wholeShadow = `${totalLeft + skew + 3},${pillTop + 3} ${totalRight + 3},${pillTop + 3} ${totalRight - skew + 3},${pillBot + 3} ${totalLeft + 3},${pillBot + 3}`;
                const datePoly = `${totalLeft + skew},${pillTop} ${splitX + (seriesLabel ? 2 : 0)},${pillTop} ${splitX - (seriesLabel ? 3 : skew)},${pillBot} ${totalLeft},${pillBot}`;
                const seriesPoly = `${splitX + 2},${pillTop} ${totalRight},${pillTop} ${totalRight - skew},${pillBot} ${splitX - 3},${pillBot}`;

                return (
                  <g>
                    <polygon
                      points={wholeShadow}
                      fill={
                        themeId === 'pop-manga'
                          ? '#111114'
                          : theme.isDark
                          ? 'rgba(0,0,0,0.62)'
                          : 'rgba(19,33,60,0.16)'
                      }
                    />

                    {/* Vibrant Solid Date Block */}
                    <polygon
                      points={datePoly}
                      fill={ringAccent}
                      stroke={themeId === 'pop-manga' ? '#111114' : ringAccent}
                      strokeWidth={themeId === 'pop-manga' ? 2 : 1.4}
                    />
                    <text
                      x={totalLeft + datePlateW / 2 + 1}
                      y={pillTop + datePlateH * 0.72}
                      textAnchor="middle"
                      fill="#0B0D12"
                      fontFamily="JetBrains Mono, Chakra Petch, monospace"
                      fontWeight="800"
                      fontSize={pos.fontSizeDate}
                      letterSpacing="0.4"
                    >
                      {node.dateLabel}
                    </text>

                    {/* Bold High-Contrast Anime Series Block */}
                    {seriesLabel && (
                      <g>
                        <polygon
                          points={seriesPoly}
                          fill={
                            themeId === 'zzz'
                              ? '#1B2030'
                              : themeId === 'blue-archive'
                              ? '#13264A'
                              : '#FFD400'
                          }
                          stroke={themeId === 'pop-manga' ? '#111114' : ringAccent}
                          strokeWidth={themeId === 'pop-manga' ? 2 : 1.5}
                        />
                        <text
                          x={splitX + seriesPillW / 2 - 1}
                          y={pillTop + datePlateH * 0.71}
                          textAnchor="middle"
                          fill={themeId === 'pop-manga' ? '#111114' : '#F8FAFF'}
                          fontFamily="Noto Sans SC, sans-serif"
                          fontWeight="800"
                          fontSize={pos.fontSizeSeries}
                        >
                          {seriesLabel}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })()}
            </>
          )}
        </g>
      </g>
    );
  };

  return (
    <div
      className="canvas-frame-wrapper"
      style={{
        width: `${fitDimensions.width}px`,
        height: `${fitDimensions.height}px`,
      }}
    >
      <svg
        viewBox={`0 0 ${virtualW} ${virtualH}`}
        width="100%"
        height="100%"
        style={{ display: 'block', background: theme.bg, userSelect: 'none' }}
      >
        <defs>
          <pattern id={`dots-${themeId}`} width="18" height="18" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r={themeId === 'pop-manga' ? 1.8 : 1.2} fill={theme.dotColor} />
          </pattern>

          <pattern id={`grid-${themeId}`} width="72" height="72" patternUnits="userSpaceOnUse">
            <path d="M 72 0 L 0 0 0 72" fill="none" stroke={theme.gridColor} strokeWidth="1.2" />
          </pattern>

          <pattern
            id={`hazard-${themeId}`}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="12" height="24" fill={theme.accent} />
            <rect
              x="12"
              width="12"
              height="24"
              fill={themeId === 'zzz' ? '#111217' : theme.accentSecondary}
            />
          </pattern>

          {/* Silk Ribbon Metallic/Neon Gradient */}
          <linearGradient id={`ribbon-grad-${themeId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={theme.railPrimary} />
            <stop offset="48%" stopColor={theme.accentTertiary} />
            <stop offset="56%" stopColor={theme.railPrimary} />
            <stop offset="100%" stopColor={theme.railSecondary} />
          </linearGradient>

          <linearGradient id={`ribbon-back-${themeId}`} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={theme.railSecondary} stopOpacity="0.55" />
            <stop offset="50%" stopColor={theme.railPrimary} stopOpacity="0.28" />
            <stop offset="100%" stopColor={theme.accentTertiary} stopOpacity="0.45" />
          </linearGradient>

          <radialGradient id={`hero-glow-${themeId}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={theme.accent} stopOpacity={theme.isDark ? '0.32' : '0.26'} />
            <stop offset="65%" stopColor={theme.accentSecondary} stopOpacity="0.1" />
            <stop offset="100%" stopColor={theme.bg} stopOpacity="0" />
          </radialGradient>

          <filter id="ribbon-glow" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Base Background */}
        <rect width={virtualW} height={virtualH} fill={theme.bg} />
        <rect width={virtualW} height={virtualH} fill={`url(#grid-${themeId})`} />
        <rect width={virtualW} height={virtualH} fill={`url(#dots-${themeId})`} />

        {/* Dynamic Background Accent Slashes & ACG Editorial Watermarks */}
        {display.showHudDecor && (
          <g>
            <polygon
              points={`${virtualW * 0.64},0 ${virtualW},0 ${virtualW},${virtualH * 0.48} ${virtualW * 0.52},${virtualH * 0.48}`}
              fill={theme.bgSecondary}
              opacity={0.78}
            />
            <polygon
              points={`0,${virtualH * 0.54} ${virtualW * 0.39},${virtualH * 0.54} ${virtualW * 0.24},${virtualH} 0,${virtualH}`}
              fill={theme.bgSecondary}
              opacity={0.78}
            />

            {/* Diagonal Speed Slash Lines for Visual Tension */}
            <line
              x1={virtualW * 0.14}
              y1={virtualH * 0.66}
              x2={virtualW * 0.88}
              y2={virtualH * 0.31}
              stroke={theme.accent}
              strokeWidth={1.5}
              strokeDasharray="24 18"
              opacity={0.22}
            />
            <line
              x1={virtualW * 0.18}
              y1={virtualH * 0.72}
              x2={virtualW * 0.84}
              y2={virtualH * 0.41}
              stroke={theme.accentSecondary}
              strokeWidth={1.5}
              strokeDasharray="10 22"
              opacity={0.22}
            />

            {/* Giant Editorial Watermarks */}
            <text
              x={virtualW * 0.04}
              y={virtualH * 0.545}
              fill={theme.watermarkColor}
              fontFamily="Syne, Chakra Petch, sans-serif"
              fontWeight="800"
              fontSize={Math.min(virtualW * 0.105, virtualH * 0.26)}
              letterSpacing="-4"
            >
              {targetDateStr}
            </text>
            <text
              x={virtualW * 0.96}
              y={virtualH * 0.545}
              textAnchor="end"
              fill={theme.watermarkColor}
              fontFamily="Syne, Chakra Petch, sans-serif"
              fontWeight="800"
              fontSize={Math.min(virtualW * 0.075, virtualH * 0.18)}
              letterSpacing="5"
            >
              CHRONO
            </text>

            {/* Floating ACG Depth Geometry Particles */}
            <g opacity={0.65}>
              <rect
                x={virtualW * 0.045}
                y={virtualH * 0.41}
                width={12}
                height={12}
                transform={`rotate(32 ${virtualW * 0.045} ${virtualH * 0.41})`}
                fill="none"
                stroke={theme.accent}
                strokeWidth={2}
              />
              <rect
                x={virtualW * 0.935}
                y={virtualH * 0.62}
                width={14}
                height={14}
                transform={`rotate(-24 ${virtualW * 0.935} ${virtualH * 0.62})`}
                fill={theme.accentSecondary}
                opacity={0.75}
              />
              <path
                d={`M ${virtualW * 0.29} ${virtualH * 0.44} h 14 M ${virtualW * 0.29 + 7} ${virtualH * 0.44 - 7} v 14`}
                stroke={theme.accentTertiary}
                strokeWidth={2.2}
              />
              <path
                d={`M ${virtualW * 0.7} ${virtualH * 0.59} h 14 M ${virtualW * 0.7 + 7} ${virtualH * 0.59 - 7} v 14`}
                stroke={theme.accent}
                strokeWidth={2.2}
              />
            </g>

            {/* Corner HUD Brackets */}
            <path d="M 26 62 L 26 26 L 62 26" fill="none" stroke={theme.accent} strokeWidth={3.5} />
            <path
              d={`M ${virtualW - 62} 26 L ${virtualW - 26} 26 L ${virtualW - 26} 62`}
              fill="none"
              stroke={theme.accentSecondary}
              strokeWidth={3.5}
            />
            <path
              d={`M 26 ${virtualH - 62} L 26 ${virtualH - 26} L 62 ${virtualH - 26}`}
              fill="none"
              stroke={theme.accentSecondary}
              strokeWidth={3.5}
            />
            <path
              d={`M ${virtualW - 62} ${virtualH - 26} L ${virtualW - 26} ${virtualH - 26} L ${virtualW - 26} ${virtualH - 62}`}
              fill="none"
              stroke={theme.accent}
              strokeWidth={3.5}
            />

            {/* Top & Bottom Hazard Accent Strips */}
            <rect
              x={virtualW * 0.72}
              y={24}
              width={virtualW * 0.22}
              height={10}
              fill={`url(#hazard-${themeId})`}
              opacity={themeId === 'blue-archive' ? 0.45 : 0.88}
            />
            <rect
              x={virtualW * 0.06}
              y={virtualH - 34}
              width={virtualW * 0.2}
              height={10}
              fill={`url(#hazard-${themeId})`}
              opacity={themeId === 'blue-archive' ? 0.45 : 0.88}
            />
          </g>
        )}

        {/* Top Editorial Title Bar */}
        <g>
          <polygon
            points={`56,22 ${56 + Math.min(540, Math.max(300, display.headline.length * 18))},22 ${42 + Math.min(540, Math.max(300, display.headline.length * 18))},56 42,56`}
            fill={theme.accent}
            stroke={themeId === 'pop-manga' ? '#111114' : 'none'}
            strokeWidth={themeId === 'pop-manga' ? 2.5 : 0}
          />
          <text
            x={64}
            y={45}
            fill={theme.textOnAccent}
            fontFamily="Chakra Petch, Noto Sans SC, sans-serif"
            fontWeight="800"
            fontSize={20}
            letterSpacing="2"
          >
            {display.headline}
          </text>

          <text
            x={virtualW - 56}
            y={54}
            textAnchor="end"
            fill={theme.textSecondary}
            fontFamily="JetBrains Mono, Noto Sans SC, monospace"
            fontWeight="700"
            fontSize={13}
            letterSpacing="1.4"
          >
            {display.subHeadline} · {beforeRange} ➔ {targetDateStr} ➔ {afterRange}
          </text>
        </g>

        {/* Bottom Metadata Ticker */}
        <text
          x={virtualW - 76}
          y={virtualH - 25}
          textAnchor="end"
          fill={theme.textSecondary}
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
          fontSize={12}
          letterSpacing="1.5"
        >
          SPEC: {canvasSize.width}×{canvasSize.height}
          {canvasSize.unit.toUpperCase()} // Z-RIBBON ARCHIVE // {formatMonthEn(targetMonth)}.
          {String(targetDay).padStart(2, '0')}
        </text>

        {/* === LAYER 1: GLOSSY MULTI-LAYER SILK Z-RIBBON (ZERO DASHES!) === */}
        <g>
          {/* Back Folded Underside Silk Ribbon */}
          <path
            d={backRibbonD}
            fill={themeId === 'pop-manga' ? '#111114' : `url(#ribbon-back-${themeId})`}
            opacity={themeId === 'pop-manga' ? 0.94 : 0.78}
          />

          {/* Main Sweeping Variable-Width Satin Silk Ribbon */}
          <path
            d={mainRibbonD}
            fill={`url(#ribbon-grad-${themeId})`}
            stroke={themeId === 'pop-manga' ? '#111114' : theme.railPrimary}
            strokeWidth={themeId === 'pop-manga' ? 3.2 : 1.6}
            filter={themeId === 'pop-manga' ? undefined : 'url(#ribbon-glow)'}
            opacity={0.96}
          />

          {/* Glossy Continuous Satin Specular Sheen Band */}
          <path
            d={innerSheenD}
            fill="#FFFFFF"
            opacity={themeId === 'zzz' ? 0.38 : themeId === 'blue-archive' ? 0.56 : 0.34}
          />

          {/* Crisp Continuous Satin Edge Rims */}
          <path
            d={topRimD}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={1.6}
            opacity={themeId === 'pop-manga' ? 0.4 : 0.65}
          />
          <path
            d={bottomRimD}
            fill="none"
            stroke={themeId === 'zzz' ? '#090A0E' : theme.accentSecondary}
            strokeWidth={1.8}
            opacity={themeId === 'pop-manga' ? 0.7 : 0.45}
          />

          {/* Continuous Tapered Secondary Weaving Silk Streamer */}
          <path
            d={accentRibbonD}
            fill={theme.accentSecondary}
            stroke={themeId === 'pop-manga' ? '#111114' : '#FFFFFF'}
            strokeWidth={themeId === 'pop-manga' ? 2 : 0.9}
            strokeOpacity={themeId === 'pop-manga' ? 1 : 0.55}
            opacity={0.92}
            pointerEvents="none"
          />
        </g>

        {/* === LAYER 2: BACKGROUND-DEPTH CHARACTER NODES === */}
        {bgLayerNodes.map(renderNode)}

        {/* === LAYER 3: FOREGROUND-DEPTH CHARACTER NODES === */}
        {fgLayerNodes.map(renderNode)}

        {/* === LAYER 4: OVERSIZED CENTER FRIEND HERO === */}
        {layout.centerPosition && renderNode(layout.centerPosition)}

        {/* Optional Print Bleed / Safe-Area Guide Overlay */}
        {canvasSize.showBleedGuide && bleedPxX > 0 && bleedPxY > 0 && (
          <g pointerEvents="none">
            <rect
              x={bleedPxX}
              y={bleedPxY}
              width={virtualW - bleedPxX * 2}
              height={virtualH - bleedPxY * 2}
              fill="none"
              stroke="#FF3B30"
              strokeWidth={2.5}
              strokeDasharray="14 8"
              opacity={0.85}
            />
            <rect
              x={bleedPxX + 8}
              y={bleedPxY + 8}
              width={215}
              height={22}
              rx={3}
              fill="rgba(255, 59, 48, 0.88)"
            />
            <text
              x={bleedPxX + 16}
              y={bleedPxY + 23}
              fill="#FFFFFF"
              fontFamily="JetBrains Mono, Noto Sans SC, monospace"
              fontWeight="700"
              fontSize={11.5}
            >
              锁边出血安全线 ({canvasSize.bleedMm}mm · 导出时隐藏)
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
