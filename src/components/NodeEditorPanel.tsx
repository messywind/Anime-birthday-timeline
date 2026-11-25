import React, { useEffect, useRef, useState } from 'react';
import {
  ImagePlus,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Wand2,
} from 'lucide-react';
import {
  fetchSingleAvatar,
  rerollSingleDateWithAI,
  searchAvatarOnline,
  type OnlineAvatarResult,
} from '../services/aiSearchService';
import type { AiProviderConfig, CharacterCandidate, TimelineNode } from '../types/timeline';

interface NodeEditorPanelProps {
  node: TimelineNode;
  aiConfig: AiProviderConfig;
  onUpdateNode: (nodeId: string, updater: (prev: TimelineNode) => TimelineNode) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const ACCENT_SWATCHES = [
  '#D8FA00',
  '#FF4E1A',
  '#00E5FF',
  '#FF2E93',
  '#A855F7',
  '#22C55E',
  '#FACC15',
  '#3B82F6',
  '#F43F5E',
  '#E2E8F0',
];

function compressUploadedImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Keep high quality (up to 900px) for sharp 900x400mm deskmat printing
        const maxDim = 900;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('无法读取该图片文件'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

export const NodeEditorPanel: React.FC<NodeEditorPanelProps> = ({
  node,
  aiConfig,
  onUpdateNode,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState('');
  const [searchQuery, setSearchQuery] = useState(node.originalName || node.name);
  const [searchHits, setSearchHits] = useState<OnlineAvatarResult[]>([]);
  const [isSearchingAvatar, setIsSearchingAvatar] = useState(false);
  const [isRerolling, setIsRerolling] = useState(false);

  useEffect(() => {
    setSearchQuery(node.originalName || node.name);
    setSearchHits([]);
    setUrlInput('');
  }, [node.id]);

  const handleFileChange = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('请选择图片文件 (PNG / JPG / WebP)', true);
      return;
    }
    try {
      const dataUrl = await compressUploadedImage(file);
      onUpdateNode(node.id, (prev) => ({
        ...prev,
        avatarUrl: dataUrl,
        avatarCrop: { zoom: 1, offsetX: 0, offsetY: 0 },
        isCustomEdited: true,
      }));
      onNotify(`已更新「${node.name}」的自定义头像`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '上传头像失败', true);
    }
  };

  const handleSearchAvatars = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setIsSearchingAvatar(true);
    try {
      const hits = await searchAvatarOnline(q, 6);
      setSearchHits(hits);
      if (hits.length === 0) {
        onNotify('未搜索到角色立绘，建议输入英文/罗马音角色名或直接上传本地头像', true);
      }
    } catch {
      onNotify('在线头像搜索暂时不可用，可直接上传本地图片', true);
    } finally {
      setIsSearchingAvatar(false);
    }
  };

  const handleSelectCandidate = async (cand: CharacterCandidate) => {
    onUpdateNode(node.id, (prev) => ({
      ...prev,
      name: cand.name,
      originalName: cand.originalName,
      series: cand.series,
      accentColor: cand.accentColor || prev.accentColor,
      avatarUrl: cand.avatarUrl || undefined,
      avatarCrop: { zoom: 1, offsetX: 0, offsetY: 0 },
    }));
    setSearchQuery(cand.originalName || cand.name);

    if (!cand.avatarUrl && (cand.originalName || cand.name)) {
      const fetched = await fetchSingleAvatar(cand.originalName, cand.name);
      if (fetched) {
        onUpdateNode(node.id, (prev) =>
          prev.name === cand.name ? { ...prev, avatarUrl: fetched } : prev
        );
      }
    }
  };

  const handleAiRerollDay = async () => {
    if (!aiConfig.apiKey.trim()) {
      onNotify('请先在「视觉与 AI」标签页填入 AI API Key', true);
      return;
    }
    setIsRerolling(true);
    try {
      const newCands = await rerollSingleDateWithAI(node, aiConfig);
      if (newCands.length === 0) {
        onNotify('AI 未返回新候选角色，请稍后重试', true);
        return;
      }
      const first = newCands[0];
      onUpdateNode(node.id, (prev) => {
        const merged = [...newCands, ...(prev.candidates ?? [])].filter(
          (item, idx, arr) => arr.findIndex((x) => x.name === item.name) === idx
        );
        return {
          ...prev,
          name: first.name,
          originalName: first.originalName,
          series: first.series,
          accentColor: first.accentColor || prev.accentColor,
          avatarUrl: undefined,
          candidates: merged,
        };
      });
      setSearchQuery(first.originalName || first.name);
      onNotify(`已为 ${node.dateLabel} 换一批角色：${first.name}`);
      const avatar = await fetchSingleAvatar(first.originalName, first.name);
      if (avatar) {
        onUpdateNode(node.id, (prev) =>
          prev.name === first.name ? { ...prev, avatarUrl: avatar } : prev
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '单日 AI 重抽失败', true);
    } finally {
      setIsRerolling(false);
    }
  };

  const roleBadge =
    node.role === 'center'
      ? '主角中心节点 // BIRTHDAY STAR'
      : node.role === 'before'
      ? `前置时间线 // D${node.offsetDays}`
      : `后续时间线 // D+${node.offsetDays}`;

  return (
    <>
      {/* Node Header & Avatar Upload */}
      <div className="panel-card">
        <div className="panel-card-header">
          <span className="panel-card-title">
            <UserCheck size={14} />
            {roleBadge}
          </span>
          <span className="hud-pill">
            <strong>{node.dateLabel}</strong>
          </span>
        </div>

        <div
          className="avatar-upload-box"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFileChange(f);
          }}
        >
          <div
            className="avatar-preview-circle"
            style={{ borderColor: node.accentColor }}
          >
            {node.avatarUrl ? (
              <img
                src={node.avatarUrl}
                alt={node.name}
                style={{
                  transform: `translate(${node.avatarCrop.offsetX}%, ${node.avatarCrop.offsetY}%) scale(${node.avatarCrop.zoom})`,
                }}
              />
            ) : (
              <span
                style={{
                  fontWeight: 900,
                  fontSize: 18,
                  color: node.accentColor,
                }}
              >
                {(node.name || '?').slice(0, 2)}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="acg-btn acg-btn-primary"
                style={{ flex: 1, padding: '6px 10px', fontSize: 12 }}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={14} />
                上传本地头像
              </button>
              {node.avatarUrl && (
                <button
                  type="button"
                  className="acg-btn acg-btn-ghost"
                  title="清除当前头像"
                  onClick={() =>
                    onUpdateNode(node.id, (prev) => ({ ...prev, avatarUrl: undefined }))
                  }
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
            <span style={{ fontSize: 10.5, color: '#8f98ad' }}>
              支持点击或拖拽本地图片到此处，印制时自动高清嵌入
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileChange(f);
              e.target.value = '';
            }}
          />
        </div>

        {/* Avatar Crop Sliders */}
        {node.avatarUrl && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 2 }}>
            <div className="field-label">
              <span>圆形头像构图微调</span>
              <button
                type="button"
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#d8fa00',
                  fontSize: 11,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                }}
                onClick={() =>
                  onUpdateNode(node.id, (prev) => ({
                    ...prev,
                    avatarCrop: { zoom: 1, offsetX: 0, offsetY: 0 },
                  }))
                }
              >
                <RotateCcw size={11} /> 重置
              </button>
            </div>
            <div className="slider-row">
              <span style={{ fontSize: 11, color: '#9ba4ba', width: 32 }}>缩放</span>
              <input
                type="range"
                min={1}
                max={2.4}
                step={0.05}
                value={node.avatarCrop.zoom}
                onChange={(e) =>
                  onUpdateNode(node.id, (prev) => ({
                    ...prev,
                    avatarCrop: { ...prev.avatarCrop, zoom: Number(e.target.value) },
                  }))
                }
              />
              <span className="slider-val">{node.avatarCrop.zoom.toFixed(2)}x</span>
            </div>
            <div className="slider-row">
              <span style={{ fontSize: 11, color: '#9ba4ba', width: 32 }}>水平</span>
              <input
                type="range"
                min={-40}
                max={40}
                step={1}
                value={node.avatarCrop.offsetX}
                onChange={(e) =>
                  onUpdateNode(node.id, (prev) => ({
                    ...prev,
                    avatarCrop: { ...prev.avatarCrop, offsetX: Number(e.target.value) },
                  }))
                }
              />
              <span className="slider-val">{node.avatarCrop.offsetX}%</span>
            </div>
            <div className="slider-row">
              <span style={{ fontSize: 11, color: '#9ba4ba', width: 32 }}>垂直</span>
              <input
                type="range"
                min={-40}
                max={40}
                step={1}
                value={node.avatarCrop.offsetY}
                onChange={(e) =>
                  onUpdateNode(node.id, (prev) => ({
                    ...prev,
                    avatarCrop: { ...prev.avatarCrop, offsetY: Number(e.target.value) },
                  }))
                }
              />
              <span className="slider-val">{node.avatarCrop.offsetY}%</span>
            </div>
          </div>
        )}

        {/* Paste Avatar Image URL */}
        <div className="field-row">
          <input
            type="url"
            className="acg-input"
            placeholder="或粘贴图片链接 URL..."
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
          />
          <button
            type="button"
            className="acg-btn acg-btn-ghost"
            style={{ flex: '0 0 auto' }}
            onClick={() => {
              if (!urlInput.trim()) return;
              onUpdateNode(node.id, (prev) => ({
                ...prev,
                avatarUrl: urlInput.trim(),
                avatarCrop: { zoom: 1, offsetX: 0, offsetY: 0 },
                isCustomEdited: true,
              }));
              setUrlInput('');
              onNotify('已应用图片链接');
            }}
          >
            应用
          </button>
        </div>
      </div>

      {/* Text & Accent Color Editing */}
      <div className="panel-card">
        <div className="panel-card-title">
          <Sparkles size={14} />
          {node.role === 'center' ? '寿星信息编辑' : '角色名称与样式编辑'}
        </div>

        <div className="field-group">
          <label className="field-label">
            <span>{node.role === 'center' ? '朋友昵称 / 姓名' : '角色显示姓名'}</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#7c859c' }}>
              显示在圆框正下方
            </span>
          </label>
          <input
            type="text"
            className="acg-input"
            value={node.name}
            onChange={(e) =>
              onUpdateNode(node.id, (prev) => ({
                ...prev,
                name: e.target.value,
                isCustomEdited: true,
              }))
            }
            placeholder={node.role === 'center' ? '输入你朋友的名字' : '输入角色名称'}
          />
        </div>

        <div className="field-group">
          <label className="field-label">
            <span>{node.role === 'center' ? '祝福副标题 / 标语' : '所属作品 / 副标签'}</span>
          </label>
          <input
            type="text"
            className="acg-input"
            value={node.series}
            onChange={(e) =>
              onUpdateNode(node.id, (prev) => ({
                ...prev,
                series: e.target.value,
                isCustomEdited: true,
              }))
            }
            placeholder={node.role === 'center' ? 'HAPPY BIRTHDAY' : '例如：海贼王 / 原神 / 绝区零'}
          />
        </div>

        <div className="field-group">
          <label className="field-label">
            <span>圆环应援印象色</span>
          </label>
          <div className="swatch-row">
            {ACCENT_SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                className={`swatch-btn ${node.accentColor.toLowerCase() === c.toLowerCase() ? 'active' : ''}`}
                style={{ background: c }}
                onClick={() => onUpdateNode(node.id, (prev) => ({ ...prev, accentColor: c }))}
              />
            ))}
            <input
              type="color"
              value={node.accentColor}
              onChange={(e) =>
                onUpdateNode(node.id, (prev) => ({ ...prev, accentColor: e.target.value }))
              }
              style={{
                width: 24,
                height: 24,
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
              }}
              title="自定义颜色"
            />
          </div>
        </div>
      </div>

      {/* Same-Day Candidates & AI Reroll (For Character Nodes) */}
      {node.role !== 'center' && (
        <div className="panel-card">
          <div className="panel-card-header">
            <span className="panel-card-title">
              <Wand2 size={14} />
              同日角色切换 ({node.dateLabel})
            </span>
            <button
              type="button"
              className="acg-btn acg-btn-ghost"
              style={{ padding: '4px 8px', fontSize: 11 }}
              disabled={isRerolling}
              onClick={() => void handleAiRerollDay()}
            >
              {isRerolling ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
              AI 换一批
            </button>
          </div>

          {node.candidates && node.candidates.length > 0 ? (
            <div className="candidate-list">
              {node.candidates.map((cand) => (
                <button
                  key={`${cand.name}-${cand.series}`}
                  type="button"
                  className={`candidate-pill ${cand.name === node.name ? 'active' : ''}`}
                  onClick={() => void handleSelectCandidate(cand)}
                >
                  <div style={{ fontWeight: 700 }}>{cand.name}</div>
                  <div style={{ fontSize: 10, color: '#8f98ad' }}>{cand.series}</div>
                </button>
              ))}
            </div>
          ) : (
            <span style={{ fontSize: 11.5, color: '#8f98ad' }}>
              点击上方「AI 换一批」或使用顶部「AI 检索全部」为 {node.dateLabel} 匹配高人气角色
            </span>
          )}
        </div>
      )}

      {/* Online Avatar Search (AniList / Jikan) */}
      {node.role !== 'center' && (
        <div className="panel-card">
          <div className="panel-card-title">
            <Search size={14} />
            在线搜角立绘 (AniList / MAL)
          </div>
          <div className="field-row">
            <input
              type="text"
              className="acg-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSearchAvatars();
              }}
              placeholder="输入英文/罗马音角色名搜索..."
            />
            <button
              type="button"
              className="acg-btn acg-btn-ghost"
              style={{ flex: '0 0 auto' }}
              disabled={isSearchingAvatar}
              onClick={() => void handleSearchAvatars()}
            >
              {isSearchingAvatar ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
              搜索
            </button>
          </div>

          {searchHits.length > 0 && (
            <div className="avatar-search-grid">
              {searchHits.map((hit, idx) => (
                <button
                  key={`${hit.imageUrl}-${idx}`}
                  type="button"
                  className="avatar-hit-btn"
                  onClick={() => {
                    onUpdateNode(node.id, (prev) => ({
                      ...prev,
                      avatarUrl: hit.imageUrl,
                      avatarCrop: { zoom: 1, offsetX: 0, offsetY: 0 },
                    }));
                    onNotify(`已替换「${node.name}」的头像`);
                  }}
                >
                  <img src={hit.imageUrl} alt={hit.name} />
                  <span className="avatar-hit-name">{hit.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
};
