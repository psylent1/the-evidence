try {
  const preference = localStorage.getItem('evidence-theme');
  if (preference === 'dark' || preference === 'light') document.documentElement.dataset.theme = preference;
} catch {}
document.addEventListener('DOMContentLoaded', () => {
  const button = document.querySelector('#theme');
  button.hidden = false;
  button.addEventListener('click', () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('evidence-theme', root.dataset.theme); } catch {}
  });
});
