import { tracks } from './music-catalog.js';
import { createAudioSourceLoader } from './audio-source.js';
import { createAudioProgress } from './audio-progress.js';
import { translateText } from './i18n-core.js';
import { initSiteShell } from './site-shell.js';

const KEY = '__fb7GlobalPlayer';

function isMusicRoute() {
  return location.pathname.startsWith('/music');
}

function getSingleton() {
  if (window[KEY]) return window[KEY];

  const sources = Object.fromEntries(tracks.map((t) => [t.id, t]));
  const audio = document.createElement('audio');
  audio.id = 'global-music-audio';
  audio.preload = 'none';
  audio.volume = 0.8;
  document.body.append(audio);

  const mini = document.createElement('aside');
  mini.id = 'mini-player';
  mini.className = 'mini-player';
  mini.hidden = true;
  mini.setAttribute('aria-label', '全局音乐播放器');
  mini.innerHTML = `
    <button type="button" class="mini-btn mini-toggle" data-original aria-label="播放" aria-pressed="false">▷</button>
    <a class="mini-info" href="/music/" data-original>
      <strong class="mini-title" translate="no"></strong>
      <small class="mini-version" translate="no"></small>
    </a>
    <div class="mini-controls">
      <button type="button" class="mini-btn mini-prev" data-original aria-label="上一首">‹</button>
      <button type="button" class="mini-btn mini-next" data-original aria-label="下一首">›</button>
      <button type="button" class="mini-btn mini-close" data-original aria-label="关闭播放器">×</button>
    </div>
    <span class="mini-bar" aria-hidden="true"><i></i></span>
  `;
  document.body.append(mini);

  const miniToggle = mini.querySelector('.mini-toggle');
  const miniTitle = mini.querySelector('.mini-title');
  const miniVersion = mini.querySelector('.mini-version');
  const miniBar = mini.querySelector('.mini-bar i');

  const state = {
    selected: tracks[0].id,
    loading: false,
    pending: false,
    request: 0,
    hasSelection: false,
    dismissed: false,
    statusMessage: '点击曲目开始播放',
    pageMount: null,
  };

  const copy = (msg) => translateText(msg, document.documentElement.lang);

  function setStatus(message) {
    state.statusMessage = message;
    if (state.pageMount?.status) {
      state.pageMount.status.textContent = copy(state.statusMessage);
    }
  }

  function syncMiniProgress() {
    if (!miniBar) return;
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const ratio = dur ? Math.min(1, Math.max(0, audio.currentTime / dur)) : 0;
    miniBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }

  function syncVisibility() {
    const show = state.hasSelection && !state.dismissed && !isMusicRoute();
    mini.hidden = !show;
  }

  function sync() {
    const playing = !audio.paused;
    const track = sources[state.selected] || tracks[0];

    // Sync floating mini capsule
    miniToggle.textContent = state.loading ? '…' : playing ? 'Ⅱ' : '▷';
    miniToggle.setAttribute('aria-label', copy(state.loading ? '载入中…' : playing ? '暂停' : '播放'));
    miniToggle.setAttribute('aria-pressed', String(playing || state.pending));
    mini.classList.toggle('is-playing', playing);
    miniTitle.textContent = track.title;
    miniVersion.textContent = track.version;
    syncVisibility();
    syncMiniProgress();

    // Sync /music/ page UI if currently mounted
    const ui = state.pageMount;
    if (!ui) return;
    if (ui.toggle) {
      ui.toggle.textContent = state.loading ? '…' : playing ? 'Ⅱ' : '▷';
      ui.toggle.setAttribute('aria-label', copy(state.loading ? '载入中…' : playing ? '暂停' : '播放'));
      ui.toggle.setAttribute('aria-pressed', String(playing || state.pending));
    }
    if (ui.playButtons) {
      for (const button of ui.playButtons) {
        const active = button.dataset.track === state.selected;
        button.setAttribute('aria-pressed', String(active && (playing || state.pending)));
        button.textContent = copy(active && state.loading ? '载入中…' : active && playing ? '暂停 Ⅱ' : '播放 ▷');
      }
    }
    if (ui.title) {
      ui.title.textContent = state.hasSelection ? track.title : copy('选择一首音乐');
    }
    if (ui.version) {
      ui.version.textContent = state.hasSelection ? track.version : copy('2 首原创 · 5 个翻唱版本');
    }
    if (ui.volume && Number(ui.volume.value) !== audio.volume) {
      ui.volume.value = String(audio.volume);
    }
  }

  const loader = createAudioSourceLoader(audio, sources, {
    onLoading: (value) => {
      state.loading = value;
      setStatus(value ? '载入音频，完成后可拖动进度' : '可以点击或拖动进度条');
      sync();
    },
    onError: () => setStatus('载入失败，请再次点击播放重试。'),
  });

  const progress = createAudioProgress(audio, () => ({
    scrub: document.getElementById('scrub'),
    elapsed: document.getElementById('elapsed'),
    total: document.getElementById('duration'),
  }));

  async function play(id) {
    const token = ++state.request;
    if (id === state.selected && (!audio.paused || state.pending)) {
      state.pending = false;
      audio.pause();
      sync();
      return;
    }
    state.selected = id;
    state.pending = true;
    state.hasSelection = true;
    state.dismissed = false;
    sync();
    try {
      if ((await loader.select(id)) && token === state.request) {
        await audio.play();
      }
    } catch {
      if (token === state.request) setStatus('播放失败，请再点击播放。');
    }
    if (token === state.request) state.pending = false;
    sync();
  }

  function step(delta) {
    const idx = tracks.findIndex((t) => t.id === state.selected);
    const next = tracks[(idx + delta + tracks.length) % tracks.length];
    if (next) play(next.id);
  }

  miniToggle.addEventListener('click', () => play(state.selected));
  mini.querySelector('.mini-prev').addEventListener('click', () => step(-1));
  mini.querySelector('.mini-next').addEventListener('click', () => step(1));
  mini.querySelector('.mini-close').addEventListener('click', () => {
    state.pending = false;
    state.dismissed = true;
    audio.pause();
    sync();
  });

  for (const evt of ['play', 'pause', 'ended']) audio.addEventListener(evt, sync);
  audio.addEventListener('timeupdate', syncMiniProgress);
  audio.addEventListener('loadedmetadata', syncMiniProgress);
  audio.addEventListener('error', () => setStatus('这个文件暂时无法播放，请切换版本或重试。'));
  addEventListener('site-languagechange', () => {
    setStatus(state.statusMessage);
    sync();
  });

  const api = {
    audio,
    play,
    sync,
    syncVisibility,
    mountMusicPage() {
      const main = document.getElementById('content');
      const toggle = document.getElementById('player-toggle');
      if (!main || !toggle) return () => {};
      if (main.dataset.musicMounted === '1') return state.pageMount?.cleanup || (() => {});
      main.dataset.musicMounted = '1';

      // Remove page's inert <audio id="music-audio"> if present so only global audio exists
      const localAudio = document.getElementById('music-audio');
      if (localAudio && localAudio !== audio) localAudio.remove();

      const ac = new AbortController();
      const { signal } = ac;
      const playButtons = Array.from(main.querySelectorAll('.play-track'));
      const status = document.getElementById('player-status');
      const title = document.getElementById('now-title');
      const version = document.getElementById('now-version');
      const volume = document.getElementById('volume');

      const cleanup = () => {
        ac.abort();
        if (state.pageMount?.main === main) state.pageMount = null;
        delete main.dataset.musicMounted;
        syncVisibility();
      };

      state.pageMount = { main, toggle, status, title, version, volume, playButtons, cleanup };

      toggle.addEventListener('click', () => play(state.selected), { signal });
      if (volume) {
        volume.value = String(audio.volume);
        volume.addEventListener('input', (e) => {
          audio.volume = Number(e.target.value);
        }, { signal });
      }
      playButtons.forEach((b) => {
        b.addEventListener('click', () => play(b.dataset.track), { signal });
      });
      main.querySelectorAll('.track-version').forEach((select) => {
        // Pre-select the active version if returning to /music/ while it's playing
        if (Array.from(select.options).some((o) => o.value === state.selected)) {
          select.value = state.selected;
          const btn = select.closest('.music-card')?.querySelector('.play-track');
          if (btn) btn.dataset.track = state.selected;
        }
        select.addEventListener('change', () => {
          const btn = select.closest('.music-card')?.querySelector('.play-track');
          if (btn) btn.dataset.track = select.value;
          sync();
        }, { signal });
      });
      main.querySelectorAll('[data-filter]').forEach((button) => {
        button.addEventListener('click', () => {
          main.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
          main.querySelectorAll('.music-card').forEach((card) => {
            card.hidden = button.dataset.filter !== 'all' && card.dataset.group !== button.dataset.filter;
          });
        }, { signal });
      });

      progress.attach();
      setStatus(state.statusMessage);
      sync();
      return cleanup;
    },
  };

  window[KEY] = api;
  return api;
}

export function mountMusicPage() {
  initSiteShell();
  return getSingleton().mountMusicPage();
}

export function syncMiniPlayerVisibility() {
  if (window[KEY]) window[KEY].syncVisibility();
}
