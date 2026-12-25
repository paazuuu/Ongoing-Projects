import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark' | 'system';
const KEY = 'koji-theme';

const prefersDark = () => window.matchMedia('(prefers-color-scheme: dark)');

const apply = (theme: Theme): void => {
  const dark = theme === 'dark' || (theme === 'system' && prefersDark().matches);
  document.documentElement.classList.toggle('dark', dark);
};

export const useTheme = (): [Theme, (theme: Theme) => void] => {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const stored = window.localStorage.getItem(KEY);
      return stored === 'dark' || stored === 'system' ? stored : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    apply(theme);
    try {
      window.localStorage.setItem(KEY, theme);
    } catch {
      // 保存できなくても表示はできる
    }
    const media = prefersDark();
    const onChange = () => apply(theme);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);

  return [theme, setTheme];
};
