import { CURATED_BIRTHDAYS, pickAccentByOffset } from '../data/animeBirthdays';
import type {
  AiProviderConfig,
  AiProviderType,
  CharacterCandidate,
  TimelineNode,
} from '../types/timeline';
import type { StrictDateSlot } from '../utils/dates';

export const DEFAULT_AI_CONFIGS: Record<
  AiProviderType,
  { label: string; baseUrl: string; defaultModel: string; placeholderKey: string }
> = {
  gemini: {
    label: 'Google Gemini API',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    placeholderKey: 'AIzaSy...',
  },
  openai: {
    label: 'OpenAI API',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    placeholderKey: 'sk-...',
  },
  deepseek: {
    label: 'DeepSeek API',
    baseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-flash',
    placeholderKey: 'sk-...',
  },
  openrouter: {
    label: 'OpenRouter API',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    placeholderKey: 'sk-or-...',
  },
  custom: {
    label: '自定义 OpenAI 兼容接口 (硅基流动/Kimi/Qwen等)',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    placeholderKey: 'sk-...',
  },
};

export interface OnlineAvatarResult {
  name: string;
  nativeName?: string;
  imageUrl: string;
  series?: string;
  source: 'AniList' | 'Jikan';
}

const avatarCache = new Map<string, string | null>();

/**
 * Searches AniList GraphQL API (free, CORS-friendly, no API key needed) for character portraits.
 */
export async function searchAvatarOnline(query: string, limit = 6): Promise<OnlineAvatarResult[]> {
  const cleaned = query.trim();
  if (!cleaned) return [];

  const results: OnlineAvatarResult[] = [];

  try {
    const gqlQuery = `
      query ($search: String, $perPage: Int) {
        Page(page: 1, perPage: $perPage) {
          characters(search: $search, sort: FAVOURITES_DESC) {
            name { full native }
            image { large medium }
            media(page: 1, perPage: 1, sort: POPULARITY_DESC) {
              nodes { title { native romaji english } }
            }
          }
        }
      }
    `;
    const resp = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: gqlQuery,
        variables: { search: cleaned, perPage: limit },
      }),
    });

    if (resp.ok) {
      const json = await resp.json();
      const chars = json?.data?.Page?.characters ?? [];
      for (const c of chars) {
        const imageUrl = c?.image?.large || c?.image?.medium;
        if (!imageUrl || imageUrl.includes('default.jpg')) continue;
        const mediaNode = c?.media?.nodes?.[0];
        results.push({
          name: c?.name?.full || cleaned,
          nativeName: c?.name?.native || undefined,
          imageUrl,
          series: mediaNode?.title?.native || mediaNode?.title?.english || mediaNode?.title?.romaji,
          source: 'AniList',
        });
      }
    }
  } catch {
    // Fall through to Jikan
  }

  if (results.length > 0) return results;

  try {
    const resp = await fetch(
      `https://api.jikan.moe/v4/characters?q=${encodeURIComponent(cleaned)}&order_by=favorites&sort=desc&limit=${limit}`
    );
    if (resp.ok) {
      const json = await resp.json();
      for (const c of json?.data ?? []) {
        const imageUrl = c?.images?.jpg?.image_url || c?.images?.webp?.image_url;
        if (!imageUrl || imageUrl.includes('questionmark')) continue;
        results.push({
          name: c?.name || cleaned,
          nativeName: c?.name_kanji || undefined,
          imageUrl,
          source: 'Jikan',
        });
      }
    }
  } catch {
    // Graceful offline fallback
  }

  return results;
}

export async function fetchSingleAvatar(
  originalName?: string,
  fallbackName?: string
): Promise<string | undefined> {
  const key = (originalName || fallbackName || '').trim().toLowerCase();
  if (!key) return undefined;
  if (avatarCache.has(key)) return avatarCache.get(key) ?? undefined;

  const hits = await searchAvatarOnline(originalName || fallbackName || '', 2);
  const url = hits[0]?.imageUrl ?? null;
  avatarCache.set(key, url);
  return url ?? undefined;
}

/**
 * Hydrates avatars for a list of timeline nodes in polite concurrency batches.
 */
export async function hydrateNodeAvatars(
  nodes: TimelineNode[],
  onNodeUpdated?: (nodeId: string, avatarUrl: string) => void
): Promise<TimelineNode[]> {
  const updated = [...nodes];
  const targets = updated.filter(
    (n) => n.role !== 'center' && !n.avatarUrl && (n.originalName || n.name)
  );

  // Run in batches of 4 to stay friendly to AniList rate limits
  const batchSize = 4;
  for (let i = 0; i < targets.length; i += batchSize) {
    const batch = targets.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (node) => {
        const url = await fetchSingleAvatar(node.originalName, node.name);
        if (url) {
          node.avatarUrl = url;
          onNodeUpdated?.(node.id, url);
        }
      })
    );
  }
  return updated;
}

/**
 * Builds an initial or instant-lookup node list for any target birthday without requiring an API key.
 */
export function buildNodesFromCurated(
  slots: StrictDateSlot[],
  existingCenter?: TimelineNode | null
): TimelineNode[] {
  return slots.map((slot) => {
    if (slot.role === 'center') {
      return {
        id: 'center',
        offsetDays: 0,
        month: slot.month,
        day: slot.day,
        dateLabel: slot.dateLabel,
        isoKey: slot.isoKey,
        role: 'center',
        name: existingCenter?.name || '我的挚友',
        series: existingCenter?.series || 'HAPPY BIRTHDAY',
        tagline: existingCenter?.tagline || 'BIRTHDAY STAR // SPECIAL EDITION',
        avatarUrl: existingCenter?.avatarUrl,
        avatarCrop: existingCenter?.avatarCrop ?? { zoom: 1, offsetX: 0, offsetY: 0 },
        accentColor: existingCenter?.accentColor || '#D8FA00',
        isCustomEdited: existingCenter?.isCustomEdited,
      };
    }

    const curated = CURATED_BIRTHDAYS[slot.isoKey];
    const primary = curated?.[0];

    return {
      id: slot.id,
      offsetDays: slot.offsetDays,
      month: slot.month,
      day: slot.day,
      dateLabel: slot.dateLabel,
      isoKey: slot.isoKey,
      role: slot.role,
      name: primary?.name ?? `${slot.dateLabel} 待AI检索`,
      originalName: primary?.originalName,
      series: primary?.series ?? '点击 AI 检索或自定义编辑',
      avatarUrl: primary?.avatarUrl,
      avatarCrop: { zoom: 1, offsetX: 0, offsetY: 0 },
      accentColor: primary?.accentColor ?? pickAccentByOffset(slot.offsetDays),
      candidates: curated ? [...curated] : undefined,
    };
  });
}

interface AiDateEntry {
  date: string; // "MM-DD"
  candidates: Array<{
    name: string;
    originalName?: string;
    series: string;
    accentColor?: string;
  }>;
}

function deepSeekEndpoint(baseUrl: string, path: 'models' | 'chat/completions'): URL {
  let url: URL;
  try {
    url = new URL(baseUrl.trim() || DEFAULT_AI_CONFIGS.deepseek.baseUrl);
  } catch {
    throw new Error('请填写完整的 DeepSeek Base URL，例如 https://api.deepseek.com');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Base URL 必须使用 https:// 或 http://');
  }
  const basePath = url.pathname.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
  url.pathname = `${basePath}/${path}`;
  return url;
}

export async function testDeepSeekConnection(config: AiProviderConfig, signal: AbortSignal) {
  const apiKey = config.apiKey.trim();
  if (!apiKey) throw new Error('请先填写 DeepSeek API Key');
  const response = await fetch(deepSeekEndpoint(config.baseUrl, 'models'), {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal,
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(`读取模型列表失败（HTTP ${response.status}）${detail?.error?.message ?? ''}`);
  }
  const result = await response.json().catch(() => null);
  if (!Array.isArray(result?.data)) throw new Error('接口未返回模型列表，请检查 Base URL');
  return result.data.length;
}

function extractJsonBlock(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return raw.slice(firstBrace, lastBrace + 1);
  }
  return raw.trim();
}

async function callAiModel(config: AiProviderConfig, prompt: string): Promise<string> {
  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    throw new Error('请先在「AI 引擎设置」中填入 API Key');
  }

  if (config.provider === 'gemini') {
    const model = config.model.trim() || 'gemini-2.5-flash';
    const base = (config.baseUrl.trim() || DEFAULT_AI_CONFIGS.gemini.baseUrl).replace(/\/+$/, '');
    const endpoint = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`Gemini API 请求失败 (${resp.status}): ${errText.slice(0, 180)}`);
    }

    const data = await resp.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini 返回内容为空');
    return text;
  }

  // OpenAI-compatible (OpenAI, DeepSeek, OpenRouter, Custom)
  const base = (config.baseUrl.trim() || DEFAULT_AI_CONFIGS[config.provider].baseUrl).replace(
    /\/+$/,
    ''
  );
  const endpoint = config.provider === 'deepseek'
    ? deepSeekEndpoint(base, 'chat/completions')
    : base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const model = config.model.trim() || DEFAULT_AI_CONFIGS[config.provider].defaultModel;

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      messages: [
        {
          role: 'system',
          content:
            '你是资深二次元动漫与二游资料专家，严格按照真实的官方设定生日回答，并只输出合法 JSON，不要包含额外解释。',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`AI 接口请求失败 (${resp.status}): ${errText.slice(0, 180)}`);
  }

  const data = await resp.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('AI 接口返回内容为空');
  return text;
}

/**
 * Calls the configured AI LLM to search accurate anime/ACG character birthdays
 * strictly matching every date in the ±N day window.
 */
export async function searchBirthdaysWithAI(
  slots: StrictDateSlot[],
  config: AiProviderConfig,
  existingCenter?: TimelineNode | null
): Promise<TimelineNode[]> {
  const nonCenterSlots = slots.filter((s) => s.role !== 'center');
  const dateListStr = nonCenterSlots.map((s) => s.isoKey).join(', ');
  const preferenceLine = config.preference.trim()
    ? `选角风格偏好：${config.preference.trim()}。`
    : '选角风格偏好：优先选择知名度高、广受喜爱的热门日漫（海贼王/火影/鬼灭/咒术/排球/进击的巨人/Fate/EVA等）及热门二次元游戏（绝区零/原神/崩坏星穹铁道/明日方舟/蔚蓝档案/女神异闻录等）的角色。';

  const prompt = `
请严格为以下每一个公历日期找出 **2 到 3 位真实官方设定生日就是这一天** 的高人气二次元（动漫/轻小说/二次元游戏）角色：
日期列表（严格按 MM-DD 匹配，一个都不能少）：[${dateListStr}]

${preferenceLine}
严禁编造生日！必须确保该角色的官方设定生日确实对应那个 MM-DD 日期。
每个角色请同时提供：
- name: 简体中文常用名（如 "罗罗诺亚·索隆"、"刻晴"）
- originalName: 英文/罗马音全名，便于在 AniList 检索官方头像（如 "Roronoa Zoro", "Keqing"）
- series: 简体中文作品名（如 "海贼王"、"原神"）
- accentColor: 符合该角色印象色的十六进制色值（如 "#22C55E"）

请严格按以下 JSON 格式输出（不要输出任何 Markdown 以外的文字）：
{
  "results": [
    {
      "date": "11-10",
      "candidates": [
        { "name": "山口忠", "originalName": "Tadashi Yamaguchi", "series": "排球少年!!", "accentColor": "#76E05E" }
      ]
    }
  ]
}
`.trim();

  const rawText = await callAiModel(config, prompt);
  const parsed = JSON.parse(extractJsonBlock(rawText)) as { results?: AiDateEntry[] };
  const entryMap = new Map<string, CharacterCandidate[]>();

  for (const item of parsed?.results ?? []) {
    if (!item?.date || !Array.isArray(item.candidates)) continue;
    const normDate = item.date.replace('.', '-').replace('/', '-').trim();
    const cleanedCandidates: CharacterCandidate[] = item.candidates
      .filter((c) => c && c.name)
      .map((c) => ({
        name: String(c.name).trim(),
        originalName: c.originalName ? String(c.originalName).trim() : undefined,
        series: c.series ? String(c.series).trim() : '二次元角色',
        accentColor:
          typeof c.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.accentColor)
            ? c.accentColor
            : undefined,
      }));
    if (cleanedCandidates.length > 0) {
      entryMap.set(normDate, cleanedCandidates);
    }
  }

  return slots.map((slot) => {
    if (slot.role === 'center') {
      return {
        id: 'center',
        offsetDays: 0,
        month: slot.month,
        day: slot.day,
        dateLabel: slot.dateLabel,
        isoKey: slot.isoKey,
        role: 'center',
        name: existingCenter?.name || '我的挚友',
        series: existingCenter?.series || 'HAPPY BIRTHDAY',
        tagline: existingCenter?.tagline || 'BIRTHDAY STAR // SPECIAL EDITION',
        avatarUrl: existingCenter?.avatarUrl,
        avatarCrop: existingCenter?.avatarCrop ?? { zoom: 1, offsetX: 0, offsetY: 0 },
        accentColor: existingCenter?.accentColor || '#D8FA00',
        isCustomEdited: existingCenter?.isCustomEdited,
      };
    }

    const aiCands = entryMap.get(slot.isoKey);
    const curatedCands = CURATED_BIRTHDAYS[slot.isoKey];
    const mergedCandidates = aiCands && aiCands.length > 0 ? aiCands : curatedCands ?? [];
    const primary = mergedCandidates[0];

    return {
      id: slot.id,
      offsetDays: slot.offsetDays,
      month: slot.month,
      day: slot.day,
      dateLabel: slot.dateLabel,
      isoKey: slot.isoKey,
      role: slot.role,
      name: primary?.name ?? `${slot.dateLabel} 角色`,
      originalName: primary?.originalName,
      series: primary?.series ?? '自定义编辑',
      avatarCrop: { zoom: 1, offsetX: 0, offsetY: 0 },
      accentColor: primary?.accentColor ?? pickAccentByOffset(slot.offsetDays),
      candidates: mergedCandidates.length > 0 ? mergedCandidates : undefined,
    };
  });
}

/**
 * Uses AI to regenerate candidate characters for a single specific date.
 */
export async function rerollSingleDateWithAI(
  node: TimelineNode,
  config: AiProviderConfig
): Promise<CharacterCandidate[]> {
  const prompt = `
请为公历日期 ${node.isoKey}（${node.month}月${node.day}日）推荐 4 位真实官方设定生日在这一天的高人气二次元角色，尽量避开「${node.name}」。
${config.preference ? `偏好：${config.preference}` : ''}
严格只返回 JSON：
{
  "candidates": [
    { "name": "中文名", "originalName": "English/Romaji Name", "series": "作品中文名", "accentColor": "#FF4E1A" }
  ]
}
`.trim();

  const rawText = await callAiModel(config, prompt);
  const parsed = JSON.parse(extractJsonBlock(rawText)) as {
    candidates?: CharacterCandidate[];
  };
  return (parsed?.candidates ?? []).filter((c) => c && c.name);
}
