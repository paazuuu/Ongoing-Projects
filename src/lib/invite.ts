const JOIN_PREFIX = '#/join/';

export const joinCodeFromUrl = (): string =>
  window.location.hash.startsWith(JOIN_PREFIX) ? decodeURIComponent(window.location.hash.slice(JOIN_PREFIX.length)) : '';

/**
 * openExternalBrowser=1 は、LINE に「アプリ内ではなく Safari や Chrome で開く」と伝える印。
 * LINE の中で開くと、1回限りのリンクがそこで使われ、ふだんのブラウザではログインできないため。
 * コードは # の後ろに置く。サーバーに送られず、リンクの下見（プレビュー）でも使われない。
 */
export const joinUrl = (code: string): string => `${window.location.origin}/?openExternalBrowser=1${JOIN_PREFIX}${code}`;

/** ABCD-EFGH-… と区切って読みやすくする */
export const formatCode = (code: string): string => code.replace(/[^0-9a-zA-Z]/g, '').toUpperCase().slice(0, 16).replace(/(.{4})(?=.)/g, '$1-');
