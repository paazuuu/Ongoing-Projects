// 読み間違えやすい I・L・O・U を除いた32文字
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 16; // 32^16 = 80ビット。総当たりは現実的に不可能

export const randomToken = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
};

export const randomCode = (): string =>
  [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((b) => ALPHABET[b % 32]).join('');

/** 手で打ったときの小文字・区切り・見間違いを吸収する */
export const normalizeCode = (input: string): string =>
  input.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');

export const sha256 = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

/** ハッシュどうしを比べるので、かかる時間から中身を推測されない */
export const safeEqual = async (a: string, b: string): Promise<boolean> => (await sha256(a)) === (await sha256(b));
