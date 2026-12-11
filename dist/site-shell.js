/* Lightweight PJAX navigation across subpages so curated BGM playback never drops. */
import { initBgmControl } from './global-player.js';
const SHELL_KEY = '__fb7ShellInit';

function isSubpagePath(pathname) {
  if (!pathname || pathname === '/' || pathname === '/index.html') return false;
  if (pathname.startsWith('/assets/')) return false;
  if (/\.(?:xml|json|pdf|png|jpe?g|webp|gif|svg|mp3|m4a|wav|ogg|zip)$/i.test(pathname)) return false;
  return /\/$|\.html$/.test(pathname);
}

function normalizeStylePath(href) {
  try {
    return new URL(href, location.href).pathname;
  } catch {
    return href;
  }
}

async function ensureStylesheets(targetDoc) {
  const existing = new Set(
    Array.from(document.head.querySelectorAll('link[rel="stylesheet"]'))
      .map((l) => normalizeStylePath(l.getAttribute('href') || ''))
  );
  const pending = [];
  for (const link of targetDoc.head.querySelectorAll('link[rel="stylesheet"]')) {
    const rawHref = link.getAttribute('href');
    if (!rawHref) continue;
    const norm = normalizeStylePath(rawHref);
    if (existing.has(norm)) continue;
    existing.add(norm);
    const nextLink = document.createElement('link');
    nextLink.rel = 'stylesheet';
    nextLink.href = rawHref;
    pending.push(
      new Promise((resolve) => {
        nextLink.addEventListener('load', resolve, { once: true });
        nextLink.addEventListener('error', resolve, { once: true });
        setTimeout(resolve, 1500);
      })
    );
    document.head.append(nextLink);
  }
  if (pending.length) await Promise.all(pending);
}

function syncTitle(targetDoc) {
  const src = targetDoc.querySelector('title');
  const dst = document.querySelector('title');
  if (!src || !dst) return;
  for (const attr of ['data-copy-zh', 'data-copy-en', 'translate']) {
    if (src.hasAttribute(attr)) dst.setAttribute(attr, src.getAttribute(attr));
    else dst.removeAttribute(attr);
  }
  dst.textContent = src.textContent;
}

function syncNavCurrent(targetDoc) {
  const targetNav = targetDoc.querySelector('.site-nav nav');
  const currentNav = document.querySelector('.site-nav nav');
  if (!targetNav || !currentNav) return;

  const targetStates = new Map();
  for (const a of targetNav.querySelectorAll('a[href]')) {
    try {
      const p = new URL(a.getAttribute('href'), location.href).pathname;
      const cur = a.getAttribute('aria-current');
      if (cur) targetStates.set(p, cur);
    } catch {}
  }
  for (const a of currentNav.querySelectorAll('a[href]')) {
    try {
      const p = new URL(a.getAttribute('href'), location.href).pathname;
      const cur = targetStates.get(p);
      if (cur) a.setAttribute('aria-current', cur);
      else a.removeAttribute('aria-current');
    } catch {}
  }
}

function syncBlogChrome(targetDoc) {
  for (const selector of ['#reading-thread', '.blog-ambient', '#blog-cosmos']) {
    document.querySelectorAll(selector).forEach((el) => el.remove());
  }
  const anchor = document.querySelector('.skip-link') || document.querySelector('.site-nav') || document.body.firstChild;
  for (const selector of ['#reading-thread', '.blog-ambient', '#blog-cosmos']) {
    const node = targetDoc.body.querySelector(selector);
    if (node) {
      document.body.insertBefore(document.importNode(node, true), anchor);
    }
  }
}

export function initSiteShell() {
  if (window[SHELL_KEY]) return;
  if (!document.querySelector('.site-nav') || !document.getElementById('content')) return;
  window[SHELL_KEY] = true;
  initBgmControl();

  let activeCleanups = [];
  let navToken = 0;

  async function mountCurrentModules(targetDoc) {
    const cleanups = [];
    const main = document.getElementById('content');
    if (!main) return cleanups;

    if (main.querySelector('#player-toggle') || main.querySelector('.music-card')) {
      const mod = await import('./global-player.js');
      cleanups.push(mod.mountMusicPage());
    } else {
      initBgmControl();
    }

    if (document.body.classList.contains('blog-page') || document.getElementById('blog-cosmos') || main.querySelector('.blog-article')) {
      const blogScript = targetDoc?.head?.querySelector('script[src*="/blog.js"]')?.getAttribute('src') || '/blog.js';
      const mod = await import(blogScript);
      if (mod.mountBlogPage) cleanups.push(mod.mountBlogPage());
    }

    if (main.querySelector('.novel') || main.querySelector('.toc details') || main.querySelector('.resume-reading')) {
      const mod = await import('./content.js');
      if (mod.mountContentPage) cleanups.push(mod.mountContentPage());
    } else {
      delete document.body.dataset.readingTheme;
    }

    return cleanups;
  }

  async function navigate(rawHref, { push = true } = {}) {
    const token = ++navToken;
    const url = new URL(rawHref, location.href);
    if (!isSubpagePath(url.pathname)) {
      location.href = url.href;
      return;
    }

    try {
      const res = await fetch(url.href, { credentials: 'same-origin' });
      if (token !== navToken) return;
      if (!res.ok) {
        location.href = url.href;
        return;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('text/html')) {
        location.href = url.href;
        return;
      }
      const html = await res.text();
      if (token !== navToken) return;

      const doc = new DOMParser().parseFromString(html, 'text/html');
      const nextMain = doc.getElementById('content');
      const currentMain = document.getElementById('content');
      if (!nextMain || !currentMain || !doc.querySelector('.site-nav')) {
        location.href = url.href;
        return;
      }

      await ensureStylesheets(doc);
      if (token !== navToken) return;

      // Clean up old page listeners/loops (both initial-load and PJAX-mounted)
      const toClean = [...(window.__fb7InitialCleanups || []), ...activeCleanups];
      window.__fb7InitialCleanups = [];
      for (const fn of toClean) {
        try { fn?.(); } catch {}
      }
      activeCleanups = [];

      // Update URL before mounting new modules so URLSearchParams (?tag=, etc.) match
      if (push) {
        history.pushState({ pjax: true }, '', url.pathname + url.search + url.hash);
      }

      // Swap head title, body classes, optional blog chrome, nav highlight, main, and footer
      syncTitle(doc);
      document.body.className = doc.body.className;
      syncBlogChrome(doc);
      syncNavCurrent(doc);

      const importedMain = document.importNode(nextMain, true);
      // Remove inert inline <audio id="music-audio"> & <script> tags before inserting
      importedMain.querySelectorAll('script, audio#music-audio').forEach((el) => el.remove());
      currentMain.replaceWith(importedMain);

      const nextFooter = doc.querySelector('.site-footer');
      const curFooter = document.querySelector('.site-footer');
      if (nextFooter && curFooter) {
        curFooter.innerHTML = nextFooter.innerHTML;
      }

      // Re-sync localized labels and mount page-specific interactivity
      dispatchEvent(new CustomEvent('site-pjax-after', { detail: { url: url.href } }));
      activeCleanups = await mountCurrentModules(doc);

      // Scroll to hash target or top
      if (url.hash) {
        const targetEl = document.getElementById(decodeURIComponent(url.hash.slice(1)));
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'instant' });
          return;
        }
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch {
      location.href = url.href;
    }
  }

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a) return;
    if (a.target && a.target !== '_self') return;
    if (a.hasAttribute('download') || a.hasAttribute('data-no-pjax')) return;
    if (a.hasAttribute('data-jump-tag')) return;

    const raw = a.getAttribute('href');
    if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || raw.startsWith('javascript:')) return;

    let url;
    try { url = new URL(raw, location.href); } catch { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search) {
      if (url.hash) return;
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!isSubpagePath(url.pathname)) return;

    e.preventDefault();
    navigate(url.href, { push: true });
  });

  addEventListener('popstate', () => {
    if (isSubpagePath(location.pathname)) {
      navigate(location.href, { push: false });
    }
  });
}
