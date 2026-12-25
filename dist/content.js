import { mountEdition } from './library/kaleidoscope/edition.js?v=2';

const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch {} },
};

export function mountContentPage() {
  const main = document.getElementById('content');
  if (!main) return () => {};
  if (main.dataset.contentMounted === '1') return () => {};
  main.dataset.contentMounted = '1';

  const ac = new AbortController();
  const { signal } = ac;
  if (main.querySelector('.book-editions')) mountEdition(main, signal);
  const wideLayout = matchMedia('(min-width:901px)');
  const arrangeTOC = () => main.querySelectorAll('.toc details').forEach((d) => { d.open = wideLayout.matches; });
  arrangeTOC();
  wideLayout.addEventListener('change', arrangeTOC, { signal });

  const article = main.querySelector('.novel');
  if (article) {
    const book = article.dataset.book;
    const key = `fb7-reading:${book}` + (main.dataset.edition ? ':' + main.dataset.edition : '');
    let fontSize = Math.max(15, Math.min(24, Number(storage.get('fb7-font-size')) || 18));
    let light = storage.get('fb7-reading-theme') === 'light';
    const theme = document.getElementById('reading-theme');
    const apply = () => {
      document.documentElement.style.setProperty('--read-size', fontSize + 'px');
      document.body.dataset.readingTheme = light ? 'light' : 'dark';
      if (theme) {
        const labels = {ja:['ライト','ダーク'],en:['Light','Dark']}[main.dataset.edition];
        if (labels) theme.translate = false;
        theme.textContent = labels ? labels[Number(light)] : light ? '深色阅读' : '浅色阅读';
        theme.setAttribute('aria-pressed', String(light));
      }
    };
    apply();
    main.querySelectorAll('[data-size]').forEach((b) => {
      b.addEventListener('click', () => {
        fontSize = Math.max(15, Math.min(24, fontSize + Number(b.dataset.size)));
        storage.set('fb7-font-size', fontSize);
        apply();
      }, { signal });
    });
    if (theme) {
      theme.addEventListener('click', () => {
        light = !light;
        storage.set('fb7-reading-theme', light ? 'light' : 'dark');
        apply();
      }, { signal });
    }
    let pending = false;
    const save = () => {
      pending = false;
      const start = article.offsetTop;
      const distance = Math.max(1, article.offsetHeight - innerHeight);
      const ratio = Math.max(0, Math.min(1, (scrollY - start) / distance));
      const prog = document.getElementById('reading-progress');
      if (prog) prog.textContent = Math.round(ratio * 100) + '%';
      storage.set(key, JSON.stringify({ path: location.pathname, title: document.title.split(' · ')[0], ratio }));
    };
    let prior = null;
    try { prior = JSON.parse(storage.get(key)); } catch {}
    if (prior?.path === location.pathname && location.hash === '#resume') {
      requestAnimationFrame(() => {
        scrollTo({
          top: article.offsetTop + Math.max(0, Math.min(1, Number(prior.ratio) || 0)) * Math.max(1, article.offsetHeight - innerHeight),
          behavior: 'instant',
        });
        save();
      });
    } else {
      save();
    }
    addEventListener('scroll', () => {
      if (!pending) { pending = true; requestAnimationFrame(save); }
    }, { passive: true, signal });
  } else {
    delete document.body.dataset.readingTheme;
  }

  main.querySelectorAll('.resume-reading').forEach((a) => {
    try {
      const saved = JSON.parse(storage.get(`fb7-reading:${a.dataset.book}` + (main.dataset.edition ? ':' + main.dataset.edition : '')));
      if (saved?.path?.startsWith(`/library/${a.dataset.book}/`) && /^\/library\/[a-z0-9-]+\/[a-z0-9-]+(?:\.html)?$/.test(saved.path)) {
        a.href = saved.path + (main.dataset.edition ? '?edition=' + main.dataset.edition : '') + '#resume';
        const prefix = {en:'Continue reading', ja:'続きを読む'}[main.dataset.edition] || '继续阅读';
        a.textContent = `${prefix} · ${saved.title}`;
        a.hidden = false;
      }
    } catch {}
  });

  return () => {
    ac.abort();
    delete main.dataset.contentMounted;
  };
}

(window.__fb7InitialCleanups ||= []).push(mountContentPage());
