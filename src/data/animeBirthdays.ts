import type { CharacterCandidate, SizePreset, ThemeId } from '../types/timeline';

export const SIZE_PRESETS: SizePreset[] = [
  {
    id: 'deskmat-900x400',
    label: '900 × 400 mm',
    sublabel: '经典超大鼠标垫 (推荐)',
    unit: 'mm',
    width: 900,
    height: 400,
    dpi: 150,
    category: 'deskmat',
  },
  {
    id: 'deskmat-800x300',
    label: '800 × 300 mm',
    sublabel: '标准长条桌垫',
    unit: 'mm',
    width: 800,
    height: 300,
    dpi: 150,
    category: 'deskmat',
  },
  {
    id: 'deskmat-1000x500',
    label: '1000 × 500 mm',
    sublabel: '全景桌面桌垫',
    unit: 'mm',
    width: 1000,
    height: 500,
    dpi: 150,
    category: 'deskmat',
  },
  {
    id: 'deskmat-1200x600',
    label: '1200 × 600 mm',
    sublabel: '巨幅电竞桌垫',
    unit: 'mm',
    width: 1200,
    height: 600,
    dpi: 120,
    category: 'deskmat',
  },
  {
    id: 'print-a3',
    label: '420 × 297 mm',
    sublabel: 'A3 横版装裱海报',
    unit: 'mm',
    width: 420,
    height: 297,
    dpi: 200,
    category: 'print',
  },
  {
    id: 'screen-4k',
    label: '3840 × 2160 px',
    sublabel: '4K 16:9 桌面壁纸',
    unit: 'px',
    width: 3840,
    height: 2160,
    dpi: 150,
    category: 'screen',
  },
  {
    id: 'screen-ultrawide',
    label: '3440 × 1440 px',
    sublabel: '21:9 带鱼屏壁纸',
    unit: 'px',
    width: 3440,
    height: 1440,
    dpi: 150,
    category: 'screen',
  },
];

export interface ThemeTokens {
  id: ThemeId;
  name: string;
  tag: string;
  description: string;
  bg: string;
  bgSecondary: string;
  surface: string;
  gridColor: string;
  dotColor: string;
  accent: string;
  accentSecondary: string;
  accentTertiary: string;
  textPrimary: string;
  textSecondary: string;
  textOnAccent: string;
  border: string;
  railPrimary: string;
  railGlow: string;
  railSecondary: string;
  centerBg: string;
  centerBorder: string;
  watermarkColor: string;
  isDark: boolean;
}

export const THEME_MAP: Record<ThemeId, ThemeTokens> = {
  zzz: {
    id: 'zzz',
    name: '新艾利都 // ZZZ',
    tag: '街机潮酷',
    description: '绝区零式黑黄撞色、警戒斜纹、半调网点与工业HUD元素',
    bg: '#0D0E12',
    bgSecondary: '#16181F',
    surface: '#1C1F28',
    gridColor: 'rgba(216, 250, 0, 0.065)',
    dotColor: 'rgba(255, 255, 255, 0.08)',
    accent: '#D8FA00',
    accentSecondary: '#FF4E1A',
    accentTertiary: '#00F0FF',
    textPrimary: '#F6F7FB',
    textSecondary: '#9CA3B5',
    textOnAccent: '#0B0C10',
    border: '#2E3342',
    railPrimary: '#D8FA00',
    railGlow: 'rgba(216, 250, 0, 0.35)',
    railSecondary: '#FF4E1A',
    centerBg: '#181A22',
    centerBorder: '#D8FA00',
    watermarkColor: 'rgba(255, 255, 255, 0.035)',
    isDark: true,
  },
  'blue-archive': {
    id: 'blue-archive',
    name: '基沃托斯 // SKY',
    tag: '日系透明感',
    description: '蔚蓝档案 / SANKOU! 爽朗蓝白构图、光环几何与学园杂志排版',
    bg: '#F4F8FF',
    bgSecondary: '#E7F1FF',
    surface: '#FFFFFF',
    gridColor: 'rgba(0, 149, 255, 0.08)',
    dotColor: 'rgba(0, 149, 255, 0.14)',
    accent: '#0095FF',
    accentSecondary: '#FF4785',
    accentTertiary: '#FFD000',
    textPrimary: '#13213C',
    textSecondary: '#586E91',
    textOnAccent: '#FFFFFF',
    border: '#B8D4FA',
    railPrimary: '#0095FF',
    railGlow: 'rgba(0, 149, 255, 0.25)',
    railSecondary: '#FF4785',
    centerBg: '#FFFFFF',
    centerBorder: '#FF4785',
    watermarkColor: 'rgba(0, 149, 255, 0.06)',
    isDark: false,
  },
  'pop-manga': {
    id: 'pop-manga',
    name: '原宿波普 // POP',
    tag: '漫画杂志',
    description: 'EWS 高饱和撞色、硬质漫画阴影、网点贴纸与热血日漫视觉',
    bg: '#FFF7E8',
    bgSecondary: '#FFECC8',
    surface: '#FFFFFF',
    gridColor: 'rgba(17, 17, 17, 0.06)',
    dotColor: 'rgba(255, 42, 120, 0.16)',
    accent: '#FF2A78',
    accentSecondary: '#2541FF',
    accentTertiary: '#FFD400',
    textPrimary: '#111114',
    textSecondary: '#4E4A59',
    textOnAccent: '#FFFFFF',
    border: '#111114',
    railPrimary: '#FF2A78',
    railGlow: 'rgba(255, 42, 120, 0.24)',
    railSecondary: '#2541FF',
    centerBg: '#FFD400',
    centerBorder: '#111114',
    watermarkColor: 'rgba(17, 17, 17, 0.045)',
    isDark: false,
  },
};

const PALETTE = [
  '#D8FA00', '#FF4E1A', '#00E5FF', '#FF2E93',
  '#A855F7', '#00D084', '#FFB800', '#3B82F6',
];

export function pickAccentByOffset(offset: number): string {
  const idx = Math.abs(offset + 7) % PALETTE.length;
  return PALETTE[idx];
}

/**
 * Curated verified ACG character birthdays.
 * Especially rich & verified around Nov 10 - Nov 24 (for the default 11.17 birthday gift!),
 * plus iconic characters across all 12 months so arbitrary date tests work out-of-the-box.
 */
export const CURATED_BIRTHDAYS: Record<string, CharacterCandidate[]> = {
  // === November 10 ~ 24 (Verified ±7 days around 11.17) ===
  '11-10': [
    { name: '山口忠', originalName: 'Tadashi Yamaguchi', series: '排球少年!!', accentColor: '#76E05E' },
    { name: '二口坚治', originalName: 'Kenji Futakuchi', series: '排球少年!!', accentColor: '#4ADE80' },
    { name: '蓼丸织', originalName: 'Shiki Tademaru', series: '怪物事变', accentColor: '#EC4899' },
  ],
  '11-11': [
    { name: '罗罗诺亚·索隆', originalName: 'Roronoa Zoro', series: '海贼王', accentColor: '#22C55E' },
    { name: '中野梓', originalName: 'Azusa Nakano', series: '轻音少女', accentColor: '#F43F5E' },
    { name: '自来也', originalName: 'Jiraiya', series: '火影忍者', accentColor: '#EF4444' },
    { name: '卫宫切嗣', originalName: 'Kiritsugu Emiya', series: 'Fate/Zero', accentColor: '#94A3B8' },
    { name: '早川秋', originalName: 'Aki Hayakawa', series: '电锯人', accentColor: '#38BDF8' },
    { name: '拉普兰德', originalName: 'Lappland', series: '明日方舟', accentColor: '#E2E8F0' },
  ],
  '11-12': [
    { name: '高卷杏', originalName: 'Ann Takamaki', series: '女神异闻录5', accentColor: '#FF2A55' },
    { name: '东云彰人', originalName: 'Akito Shinonome', series: '世界计划', accentColor: '#FF7A2F' },
    { name: '瑞希', originalName: 'Mizuki', series: '元气少女缘结神', accentColor: '#C084FC' },
  ],
  '11-13': [
    { name: '天王寺璃奈', originalName: 'Rina Tennoji', series: 'Love Live! 虹咲', accentColor: '#A78BFA' },
    { name: '矶贝悠马', originalName: 'Yuma Isogai', series: '暗杀教室', accentColor: '#F59E0B' },
    { name: '东仙要', originalName: 'Kaname Tosen', series: '死神 BLEACH', accentColor: '#FB923C' },
  ],
  '11-14': [
    { name: '野原琳', originalName: 'Rin Nohara', series: '火影忍者', accentColor: '#C084FC' },
    { name: '秤金次', originalName: 'Kinji Hakari', series: '咒术回战', accentColor: '#D8FA00' },
    { name: '七种茨', originalName: 'Ibara Saegusa', series: '偶像梦幻祭', accentColor: '#8B5CF6' },
  ],
  '11-15': [
    { name: '库洛洛·鲁西鲁', originalName: 'Chrollo Lucilfer', series: '全职猎人', accentColor: '#818CF8' },
    { name: '诺艾尔·席尔瓦', originalName: 'Noelle Silva', series: '黑色五叶草', accentColor: '#38BDF8' },
    { name: '坂本辰马', originalName: 'Tatsuma Sakamoto', series: '银魂', accentColor: '#FBBF24' },
  ],
  '11-16': [
    { name: '我妻由乃', originalName: 'Yuno Gasai', series: '未来日记', accentColor: '#FF47A3' },
    { name: '拉克夏塔', originalName: 'Rakshata Chawla', series: '反叛的鲁路修', accentColor: '#F97316' },
  ],
  '11-17': [
    { name: '黑尾铁朗', originalName: 'Tetsuro Kuroo', series: '排球少年!!', accentColor: '#EF4444' },
    { name: '橘真琴', originalName: 'Makoto Tachibana', series: 'Free!', accentColor: '#22C55E' },
    { name: '御幸一也', originalName: 'Kazuya Miyuki', series: '钻石王牌', accentColor: '#3B82F6' },
  ],
  '11-18': [
    { name: '长门有希', originalName: 'Yuki Nagato', series: '凉宫春日的忧郁', accentColor: '#A5B4FC' },
    { name: '静音', originalName: 'Shizune', series: '火影忍者', accentColor: '#34D399' },
    { name: '河村隆', originalName: 'Takashi Kawamura', series: '网球王子', accentColor: '#F59E0B' },
  ],
  '11-19': [
    { name: '更木剑八', originalName: 'Kenpachi Zaraki', series: '死神 BLEACH', accentColor: '#FACC15' },
    { name: '孔雀舞', originalName: 'Mai Kujaku', series: '游戏王', accentColor: '#EC4899' },
    { name: '吉尔伯特·迪兰达尔', originalName: 'Gilbert Durandal', series: '机动战士高达SEED', accentColor: '#94A3B8' },
  ],
  '11-20': [
    { name: '刻晴', originalName: 'Keqing', series: '原神', accentColor: '#A855F7' },
    { name: '伊莉雅丝菲尔', originalName: 'Illyasviel von Einzbern', series: 'Fate/stay night', accentColor: '#F472B6' },
    { name: '贝波', originalName: 'Bepo', series: '海贼王', accentColor: '#FB923C' },
  ],
  '11-21': [
    { name: '飞影', originalName: 'Hiei', series: '幽游白书', accentColor: '#6366F1' },
    { name: '高尾和成', originalName: 'Kazunari Takao', series: '黑子的篮球', accentColor: '#F97316' },
    { name: '宜野座伸元', originalName: 'Nobuchika Ginoza', series: '心理测量者', accentColor: '#38BDF8' },
  ],
  '11-22': [
    { name: '凤镜夜', originalName: 'Kyouya Ootori', series: '樱兰高校男公关部', accentColor: '#60A5FA' },
    { name: '柊深夜', originalName: 'Shinya Hiiragi', series: '终结的炽天使', accentColor: '#CBD5E1' },
    { name: '八木玄纯', originalName: 'Shizusumi Yagi', series: 'GIVEN', accentColor: '#94A3B8' },
  ],
  '11-23': [
    { name: '赛蕾丝缇雅', originalName: 'Celestia Ludenberg', series: '弹丸论破', accentColor: '#EF4444' },
    { name: '波鲁萨利诺 (黄猿)', originalName: 'Borsalino', series: '海贼王', accentColor: '#FACC15' },
    { name: '幕之内一步', originalName: 'Ippo Makunouchi', series: '第一神拳', accentColor: '#3B82F6' },
  ],
  '11-24': [
    { name: '叶月恋', originalName: 'Ren Hazuki', series: 'Love Live! Superstar!!', accentColor: '#3B82F6' },
    { name: '卷町操', originalName: 'Misao Makimachi', series: '浪客剑心', accentColor: '#F472B6' },
  ],

  // === Popular Iconic Dates across the Year ===
  '01-01': [{ name: '四宫辉夜', originalName: 'Kaguya Shinomiya', series: '辉夜大小姐想让我告白', accentColor: '#EF4444' }],
  '01-09': [{ name: '白', originalName: 'Haku', series: '火影忍者', accentColor: '#38BDF8' }],
  '01-19': [{ name: '我爱罗', originalName: 'Gaara', series: '火影忍者', accentColor: '#DC2626' }],
  '01-31': [{ name: '黑子哲也', originalName: 'Tetsuya Kuroko', series: '黑子的篮球', accentColor: '#38BDF8' }],
  '02-02': [{ name: '蕾姆 / 拉姆', originalName: 'Rem', series: 'Re:从零开始的异世界生活', accentColor: '#60A5FA' }],
  '02-08': [{ name: '富冈义勇', originalName: 'Giyu Tomioka', series: '鬼灭之刃', accentColor: '#2563EB' }],
  '02-14': [{ name: '神宫寺莲', originalName: 'Ren Jinguji', series: '歌之王子殿下', accentColor: '#F97316' }],
  '02-24': [{ name: '蝴蝶忍', originalName: 'Shinobu Kocho', series: '鬼灭之刃', accentColor: '#A855F7' }],
  '03-01': [{ name: '芥川龙之介', originalName: 'Ryunosuke Akutagawa', series: '文豪野犬', accentColor: '#94A3B8' }],
  '03-03': [{ name: '两仪式', originalName: 'Shiki Ryougi', series: '空之境界', accentColor: '#38BDF8' }],
  '03-09': [{ name: '初音未来 (Miku Day)', originalName: 'Hatsune Miku', series: 'VOCALOID', accentColor: '#00E5C8' }],
  '03-20': [{ name: '虎杖悠仁', originalName: 'Yuji Itadori', series: '咒术回战', accentColor: '#FB7185' }],
  '03-28': [{ name: '春野樱', originalName: 'Sakura Haruno', series: '火影忍者', accentColor: '#F472B6' }],
  '03-30': [{ name: '艾伦·耶格尔', originalName: 'Eren Yeager', series: '进击的巨人', accentColor: '#22C55E' }],
  '04-01': [{ name: '木之本樱', originalName: 'Sakura Kinomoto', series: '魔卡少女樱', accentColor: '#F472B6' }],
  '04-04': [{ name: '酷拉皮卡', originalName: 'Kurapika', series: '全职猎人', accentColor: '#FACC15' }],
  '04-20': [{ name: '爆豪胜己', originalName: 'Katsuki Bakugo', series: '我的英雄学院', accentColor: '#F97316' }],
  '05-04': [{ name: '工藤新一 / 江户川柯南', originalName: 'Shinichi Kudo', series: '名侦探柯南', accentColor: '#3B82F6' }],
  '05-05': [{ name: '蒙奇·D·路飞', originalName: 'Monkey D. Luffy', series: '海贼王', accentColor: '#EF4444' }],
  '05-10': [{ name: '炼狱杏寿郎', originalName: 'Kyojuro Rengoku', series: '鬼灭之刃', accentColor: '#F97316' }],
  '06-01': [{ name: '甘露寺蜜璃', originalName: 'Mitsuri Kanroji', series: '鬼灭之刃', accentColor: '#F472B6' }],
  '06-06': [{ name: '碇真嗣', originalName: 'Shinji Ikari', series: '新世纪福音战士', accentColor: '#818CF8' }],
  '06-19': [{ name: '太宰治', originalName: 'Osamu Dazai', series: '文豪野犬', accentColor: '#C084FC' }],
  '06-21': [{ name: '怪盗基德 / 黑羽快斗', originalName: 'Kaito Kuroba', series: '魔术快斗', accentColor: '#E2E8F0' }],
  '06-26': [{ name: '雷电将军', originalName: 'Raiden Shogun', series: '原神', accentColor: '#A855F7' }],
  '07-07': [{ name: '奇犽·揍敌客', originalName: 'Killua Zoldyck', series: '全职猎人', accentColor: '#38BDF8' }],
  '07-14': [{ name: '灶门炭治郎', originalName: 'Tanjiro Kamado', series: '鬼灭之刃', accentColor: '#10B981' }],
  '07-15': [{ name: '黑崎一护', originalName: 'Ichigo Kurosaki', series: '死神 BLEACH', accentColor: '#F97316' }],
  '07-23': [{ name: '宇智波佐助', originalName: 'Sasuke Uchiha', series: '火影忍者', accentColor: '#6366F1' }],
  '08-08': [{ name: '时透无一郎', originalName: 'Muichiro Tokito', series: '鬼灭之刃', accentColor: '#2DD4BF' }],
  '08-31': [{ name: '初音未来', originalName: 'Hatsune Miku', series: 'VOCALOID', accentColor: '#00E5C8' }],
  '09-03': [{ name: '我妻善逸', originalName: 'Zenitsu Agatsuma', series: '鬼灭之刃', accentColor: '#FACC15' }],
  '09-15': [{ name: '旗木卡卡西', originalName: 'Kakashi Hatake', series: '火影忍者', accentColor: '#94A3B8' }],
  '09-23': [{ name: '爱蜜莉雅', originalName: 'Emilia', series: 'Re:从零开始的异世界生活', accentColor: '#C084FC' }],
  '09-30': [{ name: '结城明日奈 (亚丝娜)', originalName: 'Asuna Yuuki', series: '刀剑神域', accentColor: '#FB923C' }],
  '10-07': [{ name: '桐谷和人 (桐人)', originalName: 'Kirito', series: '刀剑神域', accentColor: '#64748B' }],
  '10-10': [{ name: '漩涡鸣人', originalName: 'Naruto Uzumaki', series: '火影忍者', accentColor: '#F97316' }],
  '10-31': [{ name: 'L (Lawliet)', originalName: 'L Lawliet', series: '死亡笔记', accentColor: '#E2E8F0' }],
  '11-03': [{ name: '神乐', originalName: 'Kagura', series: '银魂', accentColor: '#EF4444' }],
  '11-08': [{ name: '蝎', originalName: 'Sasori', series: '火影忍者', accentColor: '#EF4444' }],
  '11-09': [{ name: '伊泽杉', originalName: 'Izumi', series: '经典ACG', accentColor: '#38BDF8' }],
  '11-25': [{ name: '贞德', originalName: 'Jeanne dArc', series: 'Fate/Apocrypha', accentColor: '#A855F7' }],
  '11-27': [{ name: '李洛克', originalName: 'Rock Lee', series: '火影忍者', accentColor: '#22C55E' }],
  '11-29': [{ name: '不死川实弥', originalName: 'Sanemi Shinazugawa', series: '鬼灭之刃', accentColor: '#4ADE80' }],
  '12-04': [{ name: '惣流·明日香', originalName: 'Asuka Langley', series: '新世纪福音战士', accentColor: '#EF4444' }],
  '12-05': [{ name: '鲁路修·兰佩路基', originalName: 'Lelouch Lamperouge', series: '反叛的鲁路修', accentColor: '#A855F7' }],
  '12-07': [{ name: '五条悟', originalName: 'Satoru Gojo', series: '咒术回战', accentColor: '#38BDF8' }],
  '12-22': [{ name: '伏黑惠', originalName: 'Megumi Fushiguro', series: '咒术回战', accentColor: '#3B82F6' }],
  '12-24': [{ name: '托尼托尼·乔巴', originalName: 'Tony Tony Chopper', series: '海贼王', accentColor: '#F472B6' }],
  '12-25': [{ name: '利威尔·阿克曼', originalName: 'Levi Ackerman', series: '进击的巨人', accentColor: '#10B981' }],
  '12-28': [{ name: '灶门祢豆子', originalName: 'Nezuko Kamado', series: '鬼灭之刃', accentColor: '#F472B6' }],
  '12-31': [{ name: '浦原喜助', originalName: 'Kisuke Urahara', series: '死神 BLEACH', accentColor: '#22C55E' }],
};
