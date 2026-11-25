export type ThemeId = 'zzz' | 'blue-archive' | 'pop-manga';

export interface AvatarCrop {
  zoom: number; // 1.0 to 2.5
  offsetX: number; // -50 to 50 (% of avatar box)
  offsetY: number; // -50 to 50 (% of avatar box)
}

export interface CharacterCandidate {
  name: string;
  originalName?: string;
  series: string;
  avatarUrl?: string;
  accentColor?: string;
}

export interface TimelineNode {
  id: string;
  offsetDays: number; // -7..-1, 0, +1..+7
  month: number;
  day: number;
  dateLabel: string; // e.g., "11.10"
  isoKey: string; // e.g., "11-10"
  role: 'before' | 'center' | 'after';
  name: string;
  originalName?: string;
  series: string;
  avatarUrl?: string;
  avatarCrop: AvatarCrop;
  accentColor: string;
  tagline?: string;
  candidates?: CharacterCandidate[];
  isCustomEdited?: boolean;
}

export interface CanvasSizeConfig {
  unit: 'mm' | 'px';
  width: number;
  height: number;
  dpi: number;
  presetId: string;
  showBleedGuide: boolean;
  bleedMm: number;
}

export interface DisplayOptions {
  showSeriesTag: boolean;
  showOffsetBadge: boolean;
  showHudDecor: boolean;
  headline: string;
  subHeadline: string;
  avatarScale: number;
  chaosLevel?: number;
}

export type AiProviderType = 'gemini' | 'openai' | 'deepseek' | 'openrouter' | 'custom';

export interface AiProviderConfig {
  provider: AiProviderType;
  apiKey: string;
  baseUrl: string;
  model: string;
  preference: string;
}

export interface SizePreset {
  id: string;
  label: string;
  sublabel: string;
  unit: 'mm' | 'px';
  width: number;
  height: number;
  dpi: number;
  category: 'deskmat' | 'print' | 'screen';
}

export interface ProjectState {
  targetMonth: number;
  targetDay: number;
  beforeDays: number;
  afterDays: number;
  themeId: ThemeId;
  nodes: TimelineNode[];
  canvasSize: CanvasSizeConfig;
  display: DisplayOptions;
}
