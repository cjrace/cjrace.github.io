// Apply a saved choice before the page paints. Without one, CSS follows the device.
(() => {
  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.dataset.theme = saved;
    }
  } catch {
    // The device setting still works when browser storage is unavailable.
  }
})();
