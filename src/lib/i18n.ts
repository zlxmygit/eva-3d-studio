import { useSyncExternalStore } from 'react';

export type Lang = 'zh' | 'en';

const STORAGE_KEY = 'eva_3d_lang';
export const SOURCE_REPO_URL = 'https://github.com/zlxmygit/eva-3d-studio';

function detectInitialLang(): Lang {
  if (typeof window === 'undefined') return 'zh';
  try {
    const param = new URLSearchParams(window.location.search).get('lang');
    if (param === 'zh' || param === 'en') return param;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
    const nav = (window.navigator.language || '').toLowerCase();
    return nav.startsWith('en') ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

let currentLang: Lang = detectInitialLang();
const listeners = new Set<() => void>();

function syncDom(lang: Lang) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title =
    lang === 'zh'
      ? 'EVA 3D Studio — 在线 3D 产品光追渲染工坊'
      : 'EVA 3D Studio — Browser 3D Product Path-Tracing Studio';
}

syncDom(currentLang);

export function getLang(): Lang {
  return currentLang;
}

export function setLang(next: Lang) {
  if (next === currentLang) return;
  currentLang = next;
  syncDom(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      const url = new URL(window.location.href);
      url.searchParams.set('lang', next);
      window.history.replaceState(null, '', url.toString());
    } catch {
      /* ignore */
    }
  }
  listeners.forEach((cb) => cb());
}

export function subscribeLang(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang, () => 'zh');
}

export function tr(zh: string, en: string, lang: Lang = currentLang): string {
  return lang === 'zh' ? zh : en;
}

export const MATERIAL_GROUP_ZH: Record<string, string> = {
  plastic: '塑料与橡胶',
  metal: '金属',
  glass: '玻璃与水晶',
  paint: '车漆与陶瓷',
  translucent: '半透明与玉石',
  fabric: '织物面料',
  emissive: '自发光',
  'example-bottle': '示例瓶身组件',
  other: '其他材质',
};

export const MATERIAL_PRESET_ZH: Record<string, { name: string; defaultEn: string }> = {
  'matte-plastic': { name: '哑光塑料', defaultEn: 'Matte plastic' },
  'glossy-plastic': { name: '高光塑料', defaultEn: 'Glossy plastic' },
  'brushed-aluminium': { name: '拉丝铝', defaultEn: 'Brushed aluminium' },
  'polished-chrome': { name: '抛光镀铬', defaultEn: 'Polished chrome' },
  'stainless-steel': { name: '不锈钢', defaultEn: 'Stainless steel' },
  glass: { name: '透明玻璃', defaultEn: 'Glass' },
  'frosted-glass': { name: '磨砂玻璃', defaultEn: 'Frosted glass' },
  rubber: { name: '橡胶', defaultEn: 'Rubber' },
  ceramic: { name: '釉面陶瓷', defaultEn: 'Ceramic' },
  'matte-paint': { name: '哑光漆', defaultEn: 'Matte paint' },
  'glossy-paint': { name: '高亮烤漆', defaultEn: 'Glossy paint' },
  'satin-aluminium': { name: '缎面铝', defaultEn: 'Satin aluminium' },
  'black-anodised': { name: '黑阳极氧化铝', defaultEn: 'Black anodised aluminium' },
  titanium: { name: '钛金属', defaultEn: 'Titanium' },
  gold: { name: '黄金', defaultEn: 'Gold' },
  brass: { name: '黄铜', defaultEn: 'Brass' },
  copper: { name: '红铜', defaultEn: 'Copper' },
  'rusted-iron': { name: '锈铁', defaultEn: 'Rusted iron' },
  'weathered-copper': { name: '氧化铜绿', defaultEn: 'Weathered copper' },
  'white-gloss-plastic': { name: '白色亮面塑料', defaultEn: 'White glossy plastic' },
  'soft-touch-plastic': { name: '亲肤磨砂塑料', defaultEn: 'Soft-touch plastic' },
  crystal: { name: '高折水晶', defaultEn: 'Crystal' },
  'car-paint': { name: '金属车漆（蓝）', defaultEn: 'Car paint (blue)' },
  'car-paint-silver': { name: '金属车漆（银）', defaultEn: 'Car paint (silver)' },
  wax: { name: '蜡质', defaultEn: 'Wax' },
  milk: { name: '乳液 / 牛奶', defaultEn: 'Milk' },
  jade: { name: '翡翠玉石', defaultEn: 'Jade' },
  marble: { name: '大理石', defaultEn: 'Marble' },
  skin: { name: '皮肤', defaultEn: 'Skin' },
  velvet: { name: '丝绒', defaultEn: 'Velvet' },
  cotton: { name: '棉麻', defaultEn: 'Cotton' },
  'satin-fabric': { name: '缎面布料', defaultEn: 'Satin' },
  'led-white': { name: 'LED 白光', defaultEn: 'LED light' },
  'warm-light': { name: '暖色灯珠', defaultEn: 'Warm light' },
  'neon-pink': { name: '霓虹灯管', defaultEn: 'Neon tube' },
  'amber-liquid': { name: '琥珀酒液', defaultEn: 'Whiskey' },
  'label-paper': { name: '正面标签纸', defaultEn: 'Label' },
  'back-label-paper': { name: '背面标签纸', defaultEn: 'Back label' },
  cork: { name: '软木塞', defaultEn: 'Cork shank' },
  'bottle-glass': { name: '瓶身玻璃', defaultEn: 'Bottle' },
  'bottle-cap': { name: '瓶盖', defaultEn: 'Cap' },
};

export function displayMaterialName(
  def: { name: string; presetId: string | null; builtIn: boolean },
  lang: Lang,
): string {
  if (lang === 'en') return def.name;
  if (def.presetId && MATERIAL_PRESET_ZH[def.presetId]) {
    const entry = MATERIAL_PRESET_ZH[def.presetId];
    if (def.name === entry.defaultEn) return entry.name;
  }
  if (def.name === 'New material') return '新建材质';
  return def.name;
}

export const STUDIO_PRESET_ZH: Record<string, { name: string; hint: string }> = {
  'soft-studio': {
    name: '柔和影棚 (Soft Studio)',
    hint: '顶部大柔光箱配合两侧环绕补光，适合绝大多数工业与日用产品。',
  },
  'product-photo': {
    name: '商业精修摄影 (Product Photo)',
    hint: '标准主光、辅光与轮廓光组合，提供清晰锐利的高光与边缘分离度。',
  },
  'high-contrast': {
    name: '高对比硬光 (High Contrast)',
    hint: '单侧强聚光配深邃暗影，强力刻画硬朗结构与金属轮廓。',
  },
  'white-studio': {
    name: '高调纯白影棚 (High Key White)',
    hint: '纯白环绕柔光棚与微弱地面接触影，专为玻璃、透明瓶罐与浅色包装优化。',
  },
  'outdoor-daylight': {
    name: '户外自然日光 (Outdoor Daylight)',
    hint: '晴朗天光与直射太阳，配合大地暖色漫反射补光。',
  },
};

const LIGHT_DEFAULT_ZH: Record<string, string> = {
  Key: '主光',
  Fill: '辅光',
  Rim: '轮廓光',
  Shaper: '塑形光',
  Sun: '日光',
};

export function displayLightName(name: string, lang: Lang): string {
  if (lang === 'en') return name;
  if (LIGHT_DEFAULT_ZH[name]) return LIGHT_DEFAULT_ZH[name];
  if (name.startsWith('Area light')) {
    return name.replace('Area light', '面光源');
  }
  return name;
}

export const TONE_MAPPING_ZH: Record<string, string> = {
  neutral: 'Khronos 中性保真（推荐）',
  agx: 'AgX 电影胶片感',
  aces: 'ACES Filmic 高动态',
  reinhard: 'Reinhard 压缩',
  cineon: 'Cineon',
  linear: 'Linear 线性直出',
  none: '无色调映射',
};

export const VIEW_PRESET_ZH: Record<string, string> = {
  front: '前视',
  right: '右视',
  back: '后视',
  left: '左视',
  top: '俯视',
  bottom: '仰视',
  'three-quarter': '等轴透视',
};

export function formatTimeAgoI18n(timestamp: number, lang: Lang, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 60) return lang === 'zh' ? `${seconds} 秒前` : `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return lang === 'zh' ? `${minutes} 分钟前` : `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return lang === 'zh' ? `${hours} 小时前` : `${hours}h ago`;
}

export function describeRenderI18n(engine: 'raster' | 'pathtrace', count: number, lang: Lang) {
  if (lang === 'zh') {
    return engine === 'pathtrace' ? `${count} 次光追采样` : `${count} 次光栅采样`;
  }
  const unit = engine === 'pathtrace' ? 'sample' : 'pass';
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}
