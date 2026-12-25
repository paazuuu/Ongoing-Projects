// 案件ごとに固定の色を割り当てる（操配表・カレンダーで隣り合う案件を見分けるため）。
// 優先度は色ではなく「高」の印で示す。
const PROJECT_PALETTE = [
  '#2563a8', '#c2570c', '#0f766e', '#a2356b', '#5b6b1f',
  '#6d4bb5', '#0e7490', '#a16207', '#b03a3a', '#3f6f43',
];

export const projectColor = (projectId: string): string => {
  let hash = 0;
  for (const ch of projectId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PROJECT_PALETTE[hash % PROJECT_PALETTE.length];
};

/** 塗りの上に置く文字色（明るい色なら黒、暗い色なら白） */
export const readableOn = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16);
  const lin = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  return luminance > 0.24 ? '#1b1f24' : '#ffffff';
};
