(() => {
  const root = document.documentElement;
  const button = document.getElementById('theme-toggle');
  const colourMeta = document.querySelector('meta[name="theme-color"]');
  const deviceTheme = window.matchMedia('(prefers-color-scheme: dark)');
  if (!button) return;

  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : deviceTheme.matches);
  const update = () => {
    const dark = isDark();
    button.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} mode`);
    button.setAttribute('title', `Switch to ${dark ? 'light' : 'dark'} mode`);
    button.dataset.dark = String(dark);
    colourMeta?.setAttribute('content', dark ? '#181818' : '#faf8f3');
  };

  update();
  button.hidden = false;
  button.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch {
      // Keep the choice for this page even when it cannot be saved.
    }
    update();
  });
  deviceTheme.addEventListener('change', update);
  window.addEventListener('storage', (event) => {
    if (event.key !== 'theme' && event.key !== null) return;
    if (event.newValue === 'dark' || event.newValue === 'light')
      root.dataset.theme = event.newValue;
    else delete root.dataset.theme;
    update();
  });
})();
