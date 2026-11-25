import React from 'react';
import { Download, Loader2, Maximize2, SlidersHorizontal } from 'lucide-react';
import { SIZE_PRESETS } from '../data/animeBirthdays';
import type { CanvasSizeConfig, DisplayOptions } from '../types/timeline';
import { computeExportPixels } from '../utils/dates';

interface SizeAndStylePanelProps {
  canvasSize: CanvasSizeConfig;
  display: DisplayOptions;
  isExporting: boolean;
  onChangeSize: (next: CanvasSizeConfig) => void;
  onChangeDisplay: (next: DisplayOptions) => void;
  onExport: (format: 'png' | 'jpeg') => void;
}

export const SizeAndStylePanel: React.FC<SizeAndStylePanelProps> = ({
  canvasSize,
  display,
  isExporting,
  onChangeSize,
  onChangeDisplay,
  onExport,
}) => {
  const { widthPx, heightPx, aspectRatio } = computeExportPixels(
    canvasSize.unit,
    canvasSize.width,
    canvasSize.height,
    canvasSize.dpi
  );

  return (
    <>
      {/* Quick Presets */}
      <div className="panel-card">
        <div className="panel-card-title">
          <Maximize2 size={14} />
          鼠标垫 / 海报尺寸预设
        </div>
        <div className="preset-grid">
          {SIZE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`preset-item ${canvasSize.presetId === preset.id ? 'active' : ''}`}
              onClick={() =>
                onChangeSize({
                  ...canvasSize,
                  presetId: preset.id,
                  unit: preset.unit,
                  width: preset.width,
                  height: preset.height,
                  dpi: preset.dpi,
                })
              }
            >
              <div>
                <div className="preset-item-title">{preset.label}</div>
                <div className="preset-item-sub">{preset.sublabel}</div>
              </div>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10.5,
                  color: '#8f98ad',
                }}
              >
                {(preset.width / preset.height).toFixed(2)}:1
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Free Custom Dimension Inputs */}
      <div className="panel-card">
        <div className="panel-card-header">
          <span className="panel-card-title">自由调整输出尺寸</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['mm', 'px'] as const).map((u) => (
              <button
                key={u}
                type="button"
                className={`theme-chip ${canvasSize.unit === u ? 'active' : ''}`}
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={() =>
                  onChangeSize({
                    ...canvasSize,
                    unit: u,
                    presetId: 'custom',
                    width: u === 'mm' ? 900 : 3600,
                    height: u === 'mm' ? 400 : 1600,
                  })
                }
              >
                {u.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="field-row">
          <div className="field-group">
            <label className="field-label">宽度 ({canvasSize.unit})</label>
            <input
              type="number"
              className="acg-input"
              min={50}
              max={10000}
              value={canvasSize.width}
              onChange={(e) =>
                onChangeSize({
                  ...canvasSize,
                  presetId: 'custom',
                  width: Math.max(50, Number(e.target.value) || 50),
                })
              }
            />
          </div>
          <div className="field-group">
            <label className="field-label">高度 ({canvasSize.unit})</label>
            <input
              type="number"
              className="acg-input"
              min={50}
              max={10000}
              value={canvasSize.height}
              onChange={(e) =>
                onChangeSize({
                  ...canvasSize,
                  presetId: 'custom',
                  height: Math.max(50, Number(e.target.value) || 50),
                })
              }
            />
          </div>
        </div>

        {canvasSize.unit === 'mm' && (
          <div className="field-group">
            <label className="field-label">
              <span>印制分辨率 (DPI)</span>
              <span style={{ fontFamily: 'var(--font-mono)', color: '#d8fa00', fontSize: 11 }}>
                {canvasSize.dpi} DPI
              </span>
            </label>
            <div style={{ display: 'flex', gap: 6 }}>
              {[100, 150, 200, 300].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`theme-chip ${canvasSize.dpi === d ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => onChangeSize({ ...canvasSize, dpi: d })}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        )}

        <div
          style={{
            padding: '8px 10px',
            borderRadius: 6,
            background: '#0f121a',
            border: '1px solid #2b3143',
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            color: '#c4cce0',
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
          }}
        >
          <div>
            导出像素: <strong style={{ color: '#d8fa00' }}>{widthPx} × {heightPx} px</strong>
          </div>
          <div>
            画幅比例: <strong style={{ color: '#00e5ff' }}>{aspectRatio.toFixed(2)} : 1</strong>
            {canvasSize.unit === 'mm' ? ' · 150 DPI 已足够鼠标垫高清热转印' : ''}
          </div>
        </div>

        {canvasSize.unit === 'mm' && (
          <label className="toggle-row">
            <span>显示锁边出血安全线 ({canvasSize.bleedMm}mm)</span>
            <input
              type="checkbox"
              checked={canvasSize.showBleedGuide}
              onChange={(e) =>
                onChangeSize({ ...canvasSize, showBleedGuide: e.target.checked })
              }
            />
          </label>
        )}

        <div className="field-row" style={{ marginTop: 4 }}>
          <button
            type="button"
            className="acg-btn acg-btn-primary"
            disabled={isExporting}
            onClick={() => onExport('png')}
          >
            {isExporting ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
            导出 PNG
          </button>
          <button
            type="button"
            className="acg-btn acg-btn-hot"
            disabled={isExporting}
            onClick={() => onExport('jpeg')}
          >
            {isExporting ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
            导出 JPG
          </button>
        </div>
      </div>

      {/* Layout & Visual Fine-Tuning */}
      <div className="panel-card">
        <div className="panel-card-title">
          <SlidersHorizontal size={14} />
          排版与画面文案微调
        </div>

        <div className="field-group">
          <label className="field-label">顶部主标语 (左上角斜切牌)</label>
          <input
            type="text"
            className="acg-input"
            value={display.headline}
            onChange={(e) => onChangeDisplay({ ...display, headline: e.target.value })}
          />
        </div>

        <div className="field-group">
          <label className="field-label">右上角副标语</label>
          <input
            type="text"
            className="acg-input"
            value={display.subHeadline}
            onChange={(e) => onChangeDisplay({ ...display, subHeadline: e.target.value })}
          />
        </div>

        <div className="field-group">
          <label className="field-label">
            <span>圆框头像缩放比例</span>
            <span style={{ fontFamily: 'var(--font-mono)', color: '#d8fa00' }}>
              {Math.round(display.avatarScale * 100)}%
            </span>
          </label>
          <div className="slider-row">
            <input
              type="range"
              min={0.78}
              max={1.22}
              step={0.02}
              value={display.avatarScale}
              onChange={(e) =>
                onChangeDisplay({ ...display, avatarScale: Number(e.target.value) })
              }
            />
          </div>
        </div>

        <div className="field-group">
          <label className="field-label">
            <span>丝带错落混乱度 (张力层次)</span>
            <span style={{ fontFamily: 'var(--font-mono)', color: '#d8fa00' }}>
              {Math.round((display.chaosLevel ?? 1.0) * 100)}%
            </span>
          </label>
          <div className="slider-row">
            <input
              type="range"
              min={0}
              max={1.35}
              step={0.05}
              value={display.chaosLevel ?? 1.0}
              onChange={(e) =>
                onChangeDisplay({ ...display, chaosLevel: Number(e.target.value) })
              }
            />
          </div>
        </div>

        <label className="toggle-row">
          <span>显示角色作品名称标签</span>
          <input
            type="checkbox"
            checked={display.showSeriesTag}
            onChange={(e) => onChangeDisplay({ ...display, showSeriesTag: e.target.checked })}
          />
        </label>

        <label className="toggle-row">
          <span>显示二游 HUD 装饰 / 警戒斜纹 / 大字水印</span>
          <input
            type="checkbox"
            checked={display.showHudDecor}
            onChange={(e) => onChangeDisplay({ ...display, showHudDecor: e.target.checked })}
          />
        </label>
      </div>
    </>
  );
};
