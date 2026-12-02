import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CalendarHeart,
  Download,
  Loader2,
  Maximize2,
  RotateCcw,
  Sparkles,
  UserPen,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AiSettingsPanel } from './components/AiSettingsPanel';
import { NodeEditorPanel } from './components/NodeEditorPanel';
import { SizeAndStylePanel } from './components/SizeAndStylePanel';
import { TimelineCanvas } from './components/TimelineCanvas';
import { THEME_MAP } from './data/animeBirthdays';
import {
  buildNodesFromCurated,
  DEFAULT_AI_CONFIGS,
  hydrateNodeAvatars,
  searchBirthdaysWithAI,
} from './services/aiSearchService';
import type {
  AiProviderConfig,
  ProjectState,
  ThemeId,
  TimelineNode,
} from './types/timeline';
import { exportTimelineImage } from './utils/canvasExporter';
import {
  computeExportPixels,
  formatDateLabel,
  getDaysInMonth,
  getStrictWindowDates,
} from './utils/dates';

const STORAGE_PROJECT_KEY = 'acg_bday_timeline_project_v1';
const STORAGE_AI_KEY = 'acg_bday_timeline_ai_v1';

type InspectorTab = 'node' | 'size' | 'ai';

function createInitialProject(): ProjectState {
  const targetMonth = 11;
  const targetDay = 17;
  const beforeDays = 7;
  const afterDays = 7;
  const slots = getStrictWindowDates(targetMonth, targetDay, beforeDays, afterDays);
  const nodes = buildNodesFromCurated(slots);

  return {
    targetMonth,
    targetDay,
    beforeDays,
    afterDays,
    themeId: 'zzz',
    nodes,
    canvasSize: {
      unit: 'mm',
      width: 900,
      height: 400,
      dpi: 150,
      presetId: 'deskmat-900x400',
      showBleedGuide: false,
      bleedMm: 5,
    },
    display: {
      showSeriesTag: true,
      showOffsetBadge: false,
      showHudDecor: true,
      headline: 'BIRTHDAY ARCHIVE // ±7 DAYS',
      subHeadline: 'SPECIAL EDITION DESKMAT',
      avatarScale: 1.0,
      chaosLevel: 1.0,
    },
  };
}

function loadSavedProject(): ProjectState {
  try {
    const raw = localStorage.getItem(STORAGE_PROJECT_KEY);
    if (!raw) return createInitialProject();
    const parsed = JSON.parse(raw) as ProjectState;
    if (!parsed?.nodes?.length || !parsed.canvasSize) return createInitialProject();
    // Migrate legacy spelling so AniList avatar auto-loads cleanly
    parsed.nodes = parsed.nodes.map((n) =>
      n.originalName === 'Kyoya Ootori' && !n.avatarUrl
        ? { ...n, originalName: 'Kyouya Ootori' }
        : n
    );
    return parsed;
  } catch {
    return createInitialProject();
  }
}

function loadSavedAiConfig(): AiProviderConfig {
  try {
    const raw = localStorage.getItem(STORAGE_AI_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AiProviderConfig;
      if (parsed?.provider === 'deepseek' && parsed.model === 'deepseek-chat' &&
          /^https:\/\/api\.deepseek\.com(?:\/v1)?(?:\/chat\/completions)?\/*$/i.test(
            parsed.baseUrl?.trim() || DEFAULT_AI_CONFIGS.deepseek.baseUrl
          )) {
        return { ...parsed, model: DEFAULT_AI_CONFIGS.deepseek.defaultModel };
      }
      if (parsed?.provider) return parsed;
    }
  } catch {
    // ignore
  }
  return {
    provider: 'gemini',
    apiKey: '',
    baseUrl: DEFAULT_AI_CONFIGS.gemini.baseUrl,
    model: DEFAULT_AI_CONFIGS.gemini.defaultModel,
    preference: '优先高人气日漫（海贼王/火影/鬼灭/排球/咒术/Fate）及二游（绝区零/原神/崩铁/明日方舟）角色',
  };
}

export const App: React.FC = () => {
  const [project, setProject] = useState<ProjectState>(() => loadSavedProject());
  const [aiConfig, setAiConfig] = useState<AiProviderConfig>(() => loadSavedAiConfig());
  const [selectedNodeId, setSelectedNodeId] = useState<string>('center');
  const [activeTab, setActiveTab] = useState<InspectorTab>('node');
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [isAiSearching, setIsAiSearching] = useState(false);
  const [isHydratingAvatars, setIsHydratingAvatars] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState({ width: 960, height: 540 });
  const initialHydratedRef = useRef(false);

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Persist project & AI config locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROJECT_KEY, JSON.stringify(project));
    } catch {
      // ignore storage quota errors when many large avatars are uploaded
    }
  }, [project]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_AI_KEY, JSON.stringify(aiConfig));
    } catch {
      // ignore
    }
  }, [aiConfig]);

  // Measure flex viewport dynamically so canvas scales smoothly on any screen
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      setViewportSize({
        width: el.clientWidth || 960,
        height: el.clientHeight || 540,
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-hydrate avatars once on initial load for nodes missing portraits
  const runHydrateAvatars = useCallback(
    async (targetNodes: TimelineNode[], silent = false) => {
      setIsHydratingAvatars(true);
      try {
        let count = 0;
        await hydrateNodeAvatars(targetNodes, (nodeId, avatarUrl) => {
          count += 1;
          setProject((prev) => ({
            ...prev,
            nodes: prev.nodes.map((n) =>
              n.id === nodeId && !n.avatarUrl ? { ...n, avatarUrl } : n
            ),
          }));
        });
        if (!silent) {
          notify(count > 0 ? `已成功补全 ${count} 位角色的在线头像` : '所有角色头像已就绪或离线中');
        }
      } finally {
        setIsHydratingAvatars(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (initialHydratedRef.current) return;
    initialHydratedRef.current = true;
    const missing = project.nodes.some((n) => n.role !== 'center' && !n.avatarUrl && n.originalName);
    if (missing) {
      void runHydrateAvatars(project.nodes, true);
    }
  }, [project.nodes, runHydrateAvatars]);

  const selectedNode = useMemo(
    () => project.nodes.find((n) => n.id === selectedNodeId) ?? project.nodes[0],
    [project.nodes, selectedNodeId]
  );

  const exportPixels = useMemo(
    () =>
      computeExportPixels(
        project.canvasSize.unit,
        project.canvasSize.width,
        project.canvasSize.height,
        project.canvasSize.dpi
      ),
    [project.canvasSize]
  );

  const handleUpdateNode = useCallback(
    (nodeId: string, updater: (prev: TimelineNode) => TimelineNode) => {
      setProject((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? updater(n) : n)),
      }));
    },
    []
  );

  const rebuildForDate = useCallback(
    (month: number, day: number, beforeDays: number, afterDays: number) => {
      const clampedDay = Math.min(day, getDaysInMonth(month, month === 2 && day === 29));
      const slots = getStrictWindowDates(month, clampedDay, beforeDays, afterDays);
      setProject((prev) => {
        const existingCenter = prev.nodes.find((n) => n.role === 'center') ?? null;
        const freshNodes = buildNodesFromCurated(slots, existingCenter);
        void runHydrateAvatars(freshNodes, true);
        return {
          ...prev,
          targetMonth: month,
          targetDay: clampedDay,
          beforeDays,
          afterDays,
          nodes: freshNodes,
        };
      });
      setSelectedNodeId('center');
    },
    [runHydrateAvatars]
  );

  const handleRunAiSearch = async () => {
    if (!aiConfig.apiKey.trim()) {
      setActiveTab('ai');
      notify('请先在右侧「视觉与 AI」中填入 API Key（支持 Gemini / DeepSeek / OpenAI 等）', true);
      return;
    }

    setIsAiSearching(true);
    try {
      const slots = getStrictWindowDates(
        project.targetMonth,
        project.targetDay,
        project.beforeDays,
        project.afterDays
      );
      const existingCenter = project.nodes.find((n) => n.role === 'center') ?? null;
      const aiNodes = await searchBirthdaysWithAI(slots, aiConfig, existingCenter);

      setProject((prev) => ({
        ...prev,
        nodes: aiNodes,
      }));
      notify(
        `AI 已严格匹配 ${formatDateLabel(project.targetMonth, project.targetDay)} 前后 ${project.beforeDays}/${project.afterDays} 天角色，正在自动匹配头像...`
      );
      await runHydrateAvatars(aiNodes, true);
      notify('AI 角色检索与头像匹配完成！点击任意圆框可继续二次编辑');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI 检索失败，请检查 Key 与网络配置', true);
    } finally {
      setIsAiSearching(false);
    }
  };

  const handleExport = async (format: 'png' | 'jpeg') => {
    setIsExporting(true);
    try {
      const { blob, widthPx, heightPx, filename, loadedAvatars, expectedAvatars } =
        await exportTimelineImage({
          nodes: project.nodes,
          targetMonth: project.targetMonth,
          targetDay: project.targetDay,
          themeId: project.themeId,
          canvasSize: project.canvasSize,
          display: project.display,
          format,
        });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      notify(
        `高清图已导出：${filename} (${widthPx} × ${heightPx} px · 嵌入头像 ${loadedAvatars}/${expectedAvatars})`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : '图片导出失败', true);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportProjectJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anime-bday-draft-${formatDateLabel(project.targetMonth, project.targetDay)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    notify('工程草稿 JSON 已保存');
  };

  const handleImportProjectJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ProjectState;
        if (!parsed?.nodes?.length) throw new Error('无效的草稿文件');
        setProject(parsed);
        setSelectedNodeId('center');
        notify('已恢复工程草稿');
      } catch {
        notify('导入失败：不是有效的项目 JSON 草稿', true);
      }
    };
    reader.readAsText(file);
  };

  const daysInTargetMonth = getDaysInMonth(project.targetMonth, true);

  return (
    <div className="studio-shell">
      {/* === TOP COMMAND HEADER === */}
      <header className="studio-header">
        <div className="brand-lockup">
          <div className="brand-badge">CHRONO//BDAY</div>
          <div className="brand-title-group">
            <span className="brand-title">二次元生日 Z 型时间线工坊</span>
            <span className="brand-sub">STRICT ±7D ANIME ARCHIVE // CUSTOM DESKMAT STUDIO</span>
          </div>
        </div>

        <div className="header-controls">
          {/* Arbitrary Friend Birthday Selector */}
          <div className="date-pill-group">
            <CalendarHeart size={15} color="#d8fa00" />
            <span className="date-pill-label">寿星生日</span>
            <select
              className="acg-select"
              value={project.targetMonth}
              aria-label="选择月份"
              onChange={(e) =>
                rebuildForDate(
                  Number(e.target.value),
                  project.targetDay,
                  project.beforeDays,
                  project.afterDays
                )
              }
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {m} 月
                </option>
              ))}
            </select>
            <select
              className="acg-select"
              value={project.targetDay}
              aria-label="选择日期"
              onChange={(e) =>
                rebuildForDate(
                  project.targetMonth,
                  Number(e.target.value),
                  project.beforeDays,
                  project.afterDays
                )
              }
            >
              {Array.from({ length: daysInTargetMonth }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d} 日
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="acg-btn acg-btn-hot"
            disabled={isAiSearching}
            onClick={() => void handleRunAiSearch()}
          >
            {isAiSearching ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
            {isAiSearching ? 'AI 检索中...' : 'AI 智能检索 ±7天'}
          </button>

          <button
            type="button"
            className="acg-btn acg-btn-primary"
            disabled={isExporting}
            onClick={() => void handleExport('png')}
          >
            {isExporting ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
            {isExporting ? '渲染导出中...' : '导出高清印制图'}
          </button>
        </div>
      </header>

      {/* === MAIN FLEXIBLE STUDIO BODY === */}
      <div className="studio-body">
        {/* Center Interactive Stage */}
        <main className="stage-column">
          <div className="stage-toolbar">
            <div className="stage-meta-pills">
              <span className="hud-pill">
                画幅{' '}
                <strong>
                  {project.canvasSize.width}×{project.canvasSize.height}
                  {project.canvasSize.unit}
                </strong>
              </span>
              <span className="hud-pill">
                输出{' '}
                <strong>
                  {exportPixels.widthPx}×{exportPixels.heightPx}px
                </strong>
              </span>
              <span className="hud-pill">
                严格跨度{' '}
                <strong>
                  -{project.beforeDays}D / +{project.afterDays}D ({project.nodes.length} 节点)
                </strong>
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              {/* Quick Theme Switcher */}
              <div className="theme-switcher">
                {(Object.keys(THEME_MAP) as ThemeId[]).map((tid) => {
                  const t = THEME_MAP[tid];
                  return (
                    <button
                      key={tid}
                      type="button"
                      className={`theme-chip ${project.themeId === tid ? 'active' : ''}`}
                      onClick={() => setProject((prev) => ({ ...prev, themeId: tid }))}
                    >
                      <span className="theme-dot" style={{ background: t.accent }} />
                      {t.tag}
                    </button>
                  );
                })}
              </div>

              {/* Zoom Controls */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button
                  type="button"
                  className="acg-btn acg-btn-ghost"
                  style={{ padding: '4px 7px' }}
                  onClick={() => setZoomPercent((z) => Math.max(60, z - 15))}
                  title="缩小预览"
                >
                  <ZoomOut size={13} />
                </button>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                    color: '#c5cde0',
                    minWidth: 38,
                    textAlign: 'center',
                  }}
                >
                  {zoomPercent}%
                </span>
                <button
                  type="button"
                  className="acg-btn acg-btn-ghost"
                  style={{ padding: '4px 7px' }}
                  onClick={() => setZoomPercent((z) => Math.min(200, z + 15))}
                  title="放大预览"
                >
                  <ZoomIn size={13} />
                </button>
                {zoomPercent !== 100 && (
                  <button
                    type="button"
                    className="acg-btn acg-btn-ghost"
                    style={{ padding: '4px 7px' }}
                    onClick={() => setZoomPercent(100)}
                    title="适配画布"
                  >
                    <RotateCcw size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Responsive Flex Canvas Viewport */}
          <div className="stage-viewport" ref={stageRef}>
            <TimelineCanvas
              nodes={project.nodes}
              targetMonth={project.targetMonth}
              targetDay={project.targetDay}
              themeId={project.themeId}
              canvasSize={project.canvasSize}
              display={project.display}
              selectedNodeId={selectedNodeId}
              onSelectNode={(id) => {
                setSelectedNodeId(id);
                setActiveTab('node');
              }}
              zoomPercent={zoomPercent}
              viewportWidth={viewportSize.width}
              viewportHeight={viewportSize.height}
            />
          </div>

          {/* Bottom Consecutive 15-Day Quick Navigator */}
          <div className="stage-bottom-strip">
            {project.nodes.map((node) => (
              <button
                key={node.id}
                type="button"
                className={`node-quick-chip ${node.role === 'center' ? 'center' : ''} ${
                  selectedNodeId === node.id ? 'active' : ''
                }`}
                onClick={() => {
                  setSelectedNodeId(node.id);
                  setActiveTab('node');
                }}
              >
                <span className="node-quick-date">
                  {node.role === 'center' ? `★ ${node.dateLabel}` : node.dateLabel}
                </span>
                <span className="node-quick-name">{node.name}</span>
              </button>
            ))}
          </div>
        </main>

        {/* Right Flexible Inspector Dock */}
        <aside className="inspector-sidebar">
          <div className="inspector-tabs">
            <button
              type="button"
              className={`inspector-tab ${activeTab === 'node' ? 'active' : ''}`}
              onClick={() => setActiveTab('node')}
            >
              <UserPen size={14} />
              编辑节点
            </button>
            <button
              type="button"
              className={`inspector-tab ${activeTab === 'size' ? 'active' : ''}`}
              onClick={() => setActiveTab('size')}
            >
              <Maximize2 size={14} />
              尺寸与导出
            </button>
            <button
              type="button"
              className={`inspector-tab ${activeTab === 'ai' ? 'active' : ''}`}
              onClick={() => setActiveTab('ai')}
            >
              <Bot size={14} />
              视觉与 AI
            </button>
          </div>

          <div className="inspector-scroll">
            {activeTab === 'node' && selectedNode && (
              <NodeEditorPanel
                node={selectedNode}
                aiConfig={aiConfig}
                onUpdateNode={handleUpdateNode}
                onNotify={notify}
              />
            )}

            {activeTab === 'size' && (
              <SizeAndStylePanel
                canvasSize={project.canvasSize}
                display={project.display}
                isExporting={isExporting}
                onChangeSize={(next) => setProject((prev) => ({ ...prev, canvasSize: next }))}
                onChangeDisplay={(next) => setProject((prev) => ({ ...prev, display: next }))}
                onExport={(fmt) => void handleExport(fmt)}
              />
            )}

            {activeTab === 'ai' && (
              <AiSettingsPanel
                themeId={project.themeId}
                aiConfig={aiConfig}
                beforeDays={project.beforeDays}
                afterDays={project.afterDays}
                isAiSearching={isAiSearching}
                isHydratingAvatars={isHydratingAvatars}
                onChangeTheme={(id) => setProject((prev) => ({ ...prev, themeId: id }))}
                onChangeAiConfig={setAiConfig}
                onChangeSpan={(before, after) =>
                  rebuildForDate(project.targetMonth, project.targetDay, before, after)
                }
                onRunAiSearch={() => void handleRunAiSearch()}
                onHydrateAvatars={() => void runHydrateAvatars(project.nodes, false)}
                onExportProjectJson={handleExportProjectJson}
                onImportProjectJson={handleImportProjectJson}
              />
            )}
          </div>
        </aside>
      </div>

      {/* Live Status Toast */}
      {toast && (
        <div className={`status-banner ${toast.isError ? 'error' : ''}`}>
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
};

export default App;
