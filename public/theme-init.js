(() => {
  try {
    var stored = localStorage.getItem('pace:theme') || 'system';
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = stored === 'dark' || (stored === 'system' && prefersDark) ? 'dark' : 'light';
    document.documentElement.dataset.theme = resolved;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolved === 'dark' ? '#111318' : '#f8f9fb');
    }
  } catch {
    document.documentElement.dataset.theme = 'light';
  }
})();
