// Runs before the page is drawn, so the dark theme does not flash white first.
try {
  if (localStorage.getItem('applykit_theme') === 'dark') document.documentElement.dataset.theme = 'dark';
} catch {
  // Storage is blocked: stay on the light theme.
}
