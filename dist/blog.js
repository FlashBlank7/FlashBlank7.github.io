/* Interactive filtering, reading-thread progress, and ambient starlight for /blog/. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // 1. Subtle drifting starlight canvas matching the portal universe
  const canvas = document.getElementById('blog-cosmos');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, stars = [], px = 0, py = 0, last = 0;
    const resize = () => {
      w = innerWidth;
      h = innerHeight;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: w < 760 ? 48 : 96 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: Math.random() * 1.05 + 0.25,
        a: Math.random() * 0.36 + 0.08,
        p: Math.random() * 6.28
      }));
    };
    const draw = (t) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      const time = reduced.matches ? 0 : t * 0.00018;
      for (const s of stars) {
        const x = s.x * w + (reduced.matches ? 0 : px * s.r * 5);
        const y = s.y * h + Math.sin(time + s.p) * 5;
        const alpha = s.a * (0.72 + 0.28 * Math.sin(time * 2.6 + s.p));
        ctx.fillStyle = `rgba(206,199,232,${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    resize();
    addEventListener('resize', resize);
    addEventListener('pointermove', (e) => {
      px = (e.clientX / (w || 1) - 0.5) * 2;
      py = (e.clientY / (h || 1) - 0.5) * 2;
    }, { passive: true });
    const loop = (t) => {
      if (!document.hidden && t - last > 36) {
        draw(t);
        last = t;
      }
      if (!reduced.matches) requestAnimationFrame(loop);
    };
    draw(0);
    if (!reduced.matches) requestAnimationFrame(loop);
  }

  // 2. Red-to-violet thread reading progress bar on post pages
  const bar = document.querySelector('#reading-thread i');
  const article = document.querySelector('.blog-article');
  if (bar && article) {
    const syncProgress = () => {
      const rect = article.getBoundingClientRect();
      const scrollable = Math.max(article.offsetHeight - innerHeight * 0.65, 1);
      const passed = Math.min(Math.max(-rect.top, 0), scrollable);
      bar.style.transform = `scaleX(${(passed / scrollable).toFixed(4)})`;
    };
    syncProgress();
    addEventListener('scroll', syncProgress, { passive: true });
    addEventListener('resize', syncProgress);
  }

  // 3. Scroll-reveal for prose blocks & figures
  if ('IntersectionObserver' in window && !reduced.matches) {
    const targets = document.querySelectorAll('.blog-prose > h2, .blog-prose > figure, .blog-prose > pre, .blog-prose > blockquote');
    targets.forEach((el) => el.classList.add('reveal-block'));
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      }
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    targets.forEach((el) => io.observe(el));
  }

  // 4. Tag & instant search filtering on /blog/ index
  const tagButtons = Array.from(document.querySelectorAll('[data-filter-tag]'));
  const searchInput = document.getElementById('blog-search');
  const cards = Array.from(document.querySelectorAll('.journal-card[data-tags]'));
  const yearGroups = Array.from(document.querySelectorAll('.blog-year-group'));
  const emptyHint = document.getElementById('blog-filter-empty');

  if (cards.length && (tagButtons.length || searchInput)) {
    let activeTag = new URLSearchParams(location.search).get('tag') || 'all';
    if (!tagButtons.some((b) => b.dataset.filterTag === activeTag)) activeTag = 'all';

    const syncPlaceholder = () => {
      if (!searchInput) return;
      const en = document.documentElement.lang === 'en';
      searchInput.placeholder = en ? 'Search title, tags, or summary…' : '搜标题、标签或内容摘要…';
    };
    syncPlaceholder();
    addEventListener('site-languagechange', syncPlaceholder);

    const applyFilter = (animate = true) => {
      const query = (searchInput ? searchInput.value : '').trim().toLowerCase();
      let shown = 0;

      tagButtons.forEach((btn) => {
        const selected = btn.dataset.filterTag === activeTag;
        btn.classList.toggle('is-active', selected);
        btn.setAttribute('aria-pressed', String(selected));
      });

      cards.forEach((card, idx) => {
        const tags = (card.dataset.tags || '').split('|').filter(Boolean);
        const hay = (card.dataset.search || '').toLowerCase();
        const tagOk = activeTag === 'all' || tags.includes(activeTag);
        const queryOk = !query || hay.includes(query);
        const visible = tagOk && queryOk;
        card.hidden = !visible;
        if (visible) {
          shown++;
          if (animate && !reduced.matches) {
            card.style.animation = 'none';
            void card.offsetWidth;
            card.style.animation = `blogRise .38s cubic-bezier(.16,1,.3,1) ${Math.min(idx * 35, 180)}ms both`;
          }
        }
      });

      yearGroups.forEach((group) => {
        const hasVisible = Array.from(group.querySelectorAll('.journal-card')).some((c) => !c.hidden);
        group.hidden = !hasVisible;
      });

      if (emptyHint) emptyHint.hidden = shown > 0;
    };

    tagButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTag = btn.dataset.filterTag === activeTag && activeTag !== 'all' ? 'all' : btn.dataset.filterTag;
        const url = new URL(location.href);
        if (activeTag === 'all') url.searchParams.delete('tag');
        else url.searchParams.set('tag', activeTag);
        history.replaceState(null, '', url);
        applyFilter(true);
      });
    });

    document.querySelectorAll('[data-jump-tag]').forEach((chip) => {
      chip.addEventListener('click', (e) => {
        e.preventDefault();
        activeTag = chip.dataset.jumpTag || 'all';
        const url = new URL(location.href);
        url.searchParams.set('tag', activeTag);
        history.replaceState(null, '', url);
        applyFilter(true);
      });
    });

    if (searchInput) {
      for (const evt of ['input', 'search', 'change']) {
        searchInput.addEventListener(evt, () => applyFilter(false));
      }
    }

    setTimeout(() => document.body.classList.add('blog-ready'), 750);
    applyFilter(false);
  }
})();
