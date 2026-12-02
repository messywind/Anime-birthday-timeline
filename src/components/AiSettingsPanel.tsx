import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  ImageDown,
  Loader2,
  Palette,
  Sparkles,
} from 'lucide-react';
import { THEME_MAP } from '../data/animeBirthdays';
import { DEFAULT_AI_CONFIGS, testDeepSeekConnection } from '../services/aiSearchService';
import type { AiProviderConfig, AiProviderType, ThemeId } from '../types/timeline';

interface AiSettingsPanelProps {
  themeId: ThemeId;
  aiConfig: AiProviderConfig;
  beforeDays: number;
  afterDays: number;
  isAiSearching: boolean;
  isHydratingAvatars: boolean;
  onChangeTheme: (id: ThemeId) => void;
  onChangeAiConfig: (next: AiProviderConfig) => void;
  onChangeSpan: (before: number, after: number) => void;
  onRunAiSearch: () => void;
  onHydrateAvatars: () => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
}

export const AiSettingsPanel: React.FC<AiSettingsPanelProps> = ({
  themeId,
  aiConfig,
  beforeDays,
  afterDays,
  isAiSearching,
  isHydratingAvatars,
  onChangeTheme,
  onChangeAiConfig,
  onChangeSpan,
  onRunAiSearch,
  onHydrateAvatars,
  onExportProjectJson,
  onImportProjectJson,
}) => {
  const [showKey, setShowKey] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const connectionRequest = useRef<AbortController | null>(null);
  const [testing, setTesting] = useState(false);
  const [connectionMessage, setConnectionMessage] = useState('');

  useEffect(() => {
    setTesting(false);
    setConnectionMessage('');
    return () => {
      connectionRequest.current?.abort();
      connectionRequest.current = null;
    };
  }, [aiConfig.provider, aiConfig.apiKey, aiConfig.baseUrl]);

  const handleTestConnection = async () => {
    if (connectionRequest.current) return;
    const controller = new AbortController();
    connectionRequest.current = controller;
    setTesting(true);
    setConnectionMessage('正在读取模型列表…');
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const count = await testDeepSeekConnection(aiConfig, controller.signal);
      if (connectionRequest.current === controller) {
        setConnectionMessage(`连接成功，已读取 ${count} 个模型。`);
      }
    } catch (err) {
      if (connectionRequest.current === controller) {
        let message = '连接失败，请检查网络、接口地址和服务商的跨域设置';
        if (controller.signal.aborted) message = '连接超时，请检查网络和接口地址';
        else if (err instanceof Error && !(err instanceof TypeError)) message = err.message;
        setConnectionMessage(message);
      }
    } finally {
      window.clearTimeout(timer);
      if (connectionRequest.current === controller) {
        connectionRequest.current = null;
        setTesting(false);
      }
    }
  };

  const handleProviderChange = (provider: AiProviderType) => {
    const preset = DEFAULT_AI_CONFIGS[provider];
    onChangeAiConfig({
      ...aiConfig,
      provider,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
    });
  };

  return (
    <>
      {/* 3 Curated High-ACG Visual Themes */}
      <div className="panel-card">
        <div className="panel-card-title">
          <Palette size={14} />
          二次元视觉主题风格
        </div>
        <div className="preset-grid">
          {(Object.keys(THEME_MAP) as ThemeId[]).map((id) => {
            const t = THEME_MAP[id];
            return (
              <button
                key={id}
                type="button"
                className={`preset-item ${themeId === id ? 'active' : ''}`}
                onClick={() => onChangeTheme(id)}
                style={{ flexDirection: 'column', alignItems: 'stretch', gap: 5 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="preset-item-title">{t.name}</span>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: 3,
                        background: t.bg,
                        border: '1px solid rgba(255,255,255,0.25)',
                      }}
                    />
                    <span style={{ width: 12, height: 12, borderRadius: 3, background: t.accent }} />
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: 3,
                        background: t.accentSecondary,
                      }}
                    />
                  </div>
                </div>
                <span className="preset-item-sub">{t.description}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Strict Window Span Control */}
      <div className="panel-card">
        <div className="panel-card-title">时间线严格天数跨度</div>
        <div className="field-row">
          <div className="field-group">
            <label className="field-label">生日前连续天数</label>
            <select
              className="acg-select"
              value={beforeDays}
              onChange={(e) => onChangeSpan(Number(e.target.value), afterDays)}
            >
              {[5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  严格前 {n} 天
                </option>
              ))}
            </select>
          </div>
          <div className="field-group">
            <label className="field-label">生日后连续天数</label>
            <select
              className="acg-select"
              value={afterDays}
              onChange={(e) => onChangeSpan(beforeDays, Number(e.target.value))}
            >
              {[5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  严格后 {n} 天
                </option>
              ))}
            </select>
          </div>
        </div>
        <span style={{ fontSize: 11, color: '#8f98ad' }}>
          默认严格前后 7 天（共 15 个节点），自动处理跨月与跨年连续日期。
        </span>
      </div>

      {/* AI Search Engine Config */}
      <div className="panel-card">
        <div className="panel-card-title">
          <Bot size={14} />
          AI 角色生日检索引擎
        </div>

        <div className="field-group">
          <label className="field-label">模型服务商</label>
          <select
            className="acg-select"
            value={aiConfig.provider}
            onChange={(e) => handleProviderChange(e.target.value as AiProviderType)}
          >
            {(Object.keys(DEFAULT_AI_CONFIGS) as AiProviderType[]).map((key) => (
              <option key={key} value={key}>
                {DEFAULT_AI_CONFIGS[key].label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label">
            <span>API Key (仅保存在本地浏览器)</span>
          </label>
          <div className="field-row">
            <input
              type={showKey ? 'text' : 'password'}
              className="acg-input"
              value={aiConfig.apiKey}
              onChange={(e) => onChangeAiConfig({ ...aiConfig, apiKey: e.target.value })}
              placeholder={DEFAULT_AI_CONFIGS[aiConfig.provider].placeholderKey}
            />
            <button
              type="button"
              className="acg-btn acg-btn-ghost"
              style={{ flex: '0 0 auto' }}
              onClick={() => setShowKey((s) => !s)}
            >
              {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label">模型名称 (Model)</label>
          <input
            type="text"
            className="acg-input"
            value={aiConfig.model}
            onChange={(e) => onChangeAiConfig({ ...aiConfig, model: e.target.value })}
          />
        </div>

        <div className="field-group">
          <label className="field-label">接口地址 (Base URL)</label>
          <input
            type="text"
            className="acg-input"
            value={aiConfig.baseUrl}
            onChange={(e) => onChangeAiConfig({ ...aiConfig, baseUrl: e.target.value })}
          />
          {aiConfig.provider === 'deepseek' && (
            <>
              <button type="button" className="acg-btn" disabled={testing} onClick={handleTestConnection}>
                {testing ? '正在测试…' : '测试 DeepSeek 连接'}
              </button>
              <small role="status">{connectionMessage || '填写地址和 API Key 后，可测试连接或直接检索角色。'}</small>
            </>
          )}
        </div>

        <div className="field-group">
          <label className="field-label">二次元选角偏好提示词 (可选)</label>
          <textarea
            className="acg-input"
            rows={2}
            value={aiConfig.preference}
            onChange={(e) => onChangeAiConfig({ ...aiConfig, preference: e.target.value })}
            placeholder="例如：优先绝区零、原神、崩铁、明日方舟、火影、海贼王、排球少年高人气角色"
            style={{ resize: 'vertical', lineHeight: 1.45 }}
          />
        </div>

        <button
          type="button"
          className="acg-btn acg-btn-primary"
          disabled={isAiSearching}
          onClick={onRunAiSearch}
        >
          {isAiSearching ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
          {isAiSearching ? 'AI 检索角色与头像中...' : 'AI 检索当前生日 ±N 天角色'}
        </button>

        <button
          type="button"
          className="acg-btn"
          disabled={isHydratingAvatars}
          onClick={onHydrateAvatars}
        >
          {isHydratingAvatars ? <Loader2 size={14} className="spin" /> : <ImageDown size={14} />}
          {isHydratingAvatars ? '正在补全角色头像...' : '联网一键补全缺失头像 (AniList)'}
        </button>
      </div>

      {/* Project Backup JSON */}
      <div className="panel-card">
        <div className="panel-card-title">工程草稿备份</div>
        <div className="field-row">
          <button type="button" className="acg-btn acg-btn-ghost" onClick={onExportProjectJson}>
            <Download size={13} />
            保存草稿 JSON
          </button>
          <button
            type="button"
            className="acg-btn acg-btn-ghost"
            onClick={() => importRef.current?.click()}
          >
            <FolderOpen size={13} />
            导入草稿
          </button>
        </div>
        <input
          ref={importRef}
          type="file"
          accept="application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportProjectJson(f);
            e.target.value = '';
          }}
        />
      </div>
    </>
  );
};
