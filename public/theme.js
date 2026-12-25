// 表示が一瞬白く光らないよう、描画の前に明暗を決める
try {
  var theme = localStorage.getItem('koji-theme');
  if (theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark');
  }
} catch (e) {}
