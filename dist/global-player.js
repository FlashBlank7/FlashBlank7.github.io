import { tracks as showcaseTracks } from './music-catalog.js';
import { createAudioSourceLoader } from './audio-source.js';
import { createAudioProgress } from './audio-progress.js';
import { translateText } from './i18n-core.js';
import { initSiteShell } from './site-shell.js';

const KEY = '__fb7AudioHub';

// Curated site-wide background music (separate from the /music/ showcase works).
const BGM_TRACKS = [
  {
    id: 'bgm-galaxy-original',
    title: 'ガラシーの色',
    subtitleZh: '原版 · 精选 BGM',
    subtitleEn: 'Original · BGM',
    src: '/assets/galaxy-no-iro.mp3',
    type: 'audio/mpeg',
  },
  {
    id: 'bgm-galaxy-ai',
    title: 'ガラシーの色',
    subtitleZh: 'AI 改编版 · 精选 BGM',
    subtitleEn: 'AI Arrange · BGM',
    src: '/assets/galaxy-no-iro-ai.mp3',
    type: 'audio/mpeg',
  },
];

function isEn() {
  return document.documentElement.lang === 'en';
}

function getHub() {
  if (window[KEY]) return window[KEY];

  const bgmSources = Object.fromEntries(BGM_TRACKS.map((t) => [t.id, t]));
  const showcaseSources = Object.fromEntries(showcaseTracks.map((t) => [t.id, t]));

  // Persistent BGM <audio> (survives PJAX navigation across all subpages)
  const bgmAudio = document.createElement('audio');
  bgmAudio.id = 'global-bgm-audio';
  bgmAudio.preload = 'none';
  bgmAudio.volume = 0.7;
  document.body.append(bgmAudio);

  // Dedicated /music/ showcase <audio> (plays originals & covers on /music/)
  const showcaseAudio = document.createElement('audio');
  showcaseAudio.id = 'showcase-music-audio';
  showcaseAudio.preload = 'none';
  showcaseAudio.volume = 0.8;
  document.body.append(showcaseAudio);

  // Floating minimal capsule for the curated BGM player
  const mini = document.createElement('aside');
  mini.id = 'mini-player';
  mini.className = 'mini-player';
  mini.hidden = true;
  mini.setAttribute('aria-label', '背景音乐播放器');
  mini.innerHTML = `
    <button type="button" class="mini-btn mini-toggle" data-original aria-label="播放背景音乐" aria-pressed="false">▷</button>
    <div class="mini-info" data-original>
      <strong class="mini-title" translate="no"></strong>
      <small class="mini-version" translate="no"></small>
    </div>
    <div class="mini-controls">
      <button type="button" class="mini-btn mini-switch" data-original aria-label="切换另一版银河之彩" title="切换原版 / AI 改编版">⇄</button>
      <button type="button" class="mini-btn mini-close" data-original aria-label="关闭背景音乐">×</button>
    </div>
    <span class="mini-bar" aria-hidden="true"><i></i></span>
  `;
  document.body.append(mini);

  const miniToggle = mini.querySelector('.mini-toggle');
  const miniTitle = mini.querySelector('.mini-title');
  const miniVersion = mini.querySelector('.mini-version');
  const miniSwitch = mini.querySelector('.mini-switch');
  const miniBar = mini.querySelector('.mini-bar i');

  const bgm = {
    selected: BGM_TRACKS[0].id,
    loading: false,
    pending: false,
    request: 0,
    active: false,
    dismissed: false,
  };

  const showcase = {
    selected: showcaseTracks[0].id,
    loading: false,
    pending: false,
    request: 0,
    hasSelection: false,
    statusMessage: '点击曲目开始播放',
    pageMount: null,
  };

  const copy = (msg) => translateText(msg, document.documentElement.lang);

  function getNavButton() {
    const header = document.querySelector('.site-nav');
    if (!header) return null;
    let btn = document.getElementById('nav-bgm-toggle');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'nav-bgm-toggle';
      btn.className = 'nav-bgm-toggle';
      btn.setAttribute('data-original', '');
      btn.setAttribute('translate', 'no');
      btn.setAttribute('aria-pressed', 'false');
      btn.innerHTML = '<span class="bgm-eq" aria-hidden="true"><i></i><i></i><i></i></span><span class="bgm-label">BGM</span>';
      btn.addEventListener('click', () => toggleBgm());
      const switcher = header.querySelector('[data-language-switcher]');
      if (switcher) header.insertBefore(btn, switcher);
      else header.append(btn);
    }
    return btn;
  }

  function syncBgmProgress() {
    if (!miniBar) return;
    const dur = Number.isFinite(bgmAudio.duration) && bgmAudio.duration > 0 ? bgmAudio.duration : 0;
    const ratio = dur ? Math.min(1, Math.max(0, bgmAudio.currentTime / dur)) : 0;
    miniBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }

  function syncBgmUI() {
    const playing = !bgmAudio.paused;
    const track = bgmSources[bgm.selected] || BGM_TRACKS[0];
    const en = isEn();

    const navBtn = getNavButton();
    if (navBtn) {
      navBtn.classList.toggle('is-playing', playing);
      navBtn.classList.toggle('is-loading', bgm.loading);
      navBtn.setAttribute('aria-pressed', String(playing || bgm.pending));
      navBtn.setAttribute('aria-label', en ? (playing ? 'Pause BGM' : 'Play BGM') : (playing ? '暂停背景音乐' : '开启背景音乐'));
      navBtn.title = en
        ? `${track.title} (${track.subtitleEn})`
        : `${track.title}（${track.subtitleZh}）`;
    }

    miniToggle.textContent = bgm.loading ? '…' : playing ? 'Ⅱ' : '▷';
    miniToggle.setAttribute('aria-label', en ? (playing ? 'Pause BGM' : 'Play BGM') : (playing ? '暂停背景音乐' : '播放背景音乐'));
    miniToggle.setAttribute('aria-pressed', String(playing || bgm.pending));
    miniSwitch.setAttribute('aria-label', en ? 'Switch BGM version' : '切换原版 / AI 改编版');
    miniSwitch.title = en ? 'Switch Original / AI Arrange' : '切换原版 / AI 改编版';
    mini.classList.toggle('is-playing', playing);
    miniTitle.textContent = track.title;
    miniVersion.textContent = en ? track.subtitleEn : track.subtitleZh;
    mini.hidden = !(bgm.active && !bgm.dismissed);
    syncBgmProgress();
  }

  function setShowcaseStatus(message) {
    showcase.statusMessage = message;
    if (showcase.pageMount?.status) {
      showcase.pageMount.status.textContent = copy(showcase.statusMessage);
    }
  }

  function syncShowcaseUI() {
    const ui = showcase.pageMount;
    if (!ui) return;
    const playing = !showcaseAudio.paused;
    const track = showcaseSources[showcase.selected] || showcaseTracks[0];
    if (ui.toggle) {
      ui.toggle.textContent = showcase.loading ? '…' : playing ? 'Ⅱ' : '▷';
      ui.toggle.setAttribute('aria-label', copy(showcase.loading ? '载入中…' : playing ? '暂停' : '播放'));
      ui.toggle.setAttribute('aria-pressed', String(playing || showcase.pending));
    }
    if (ui.playButtons) {
      for (const button of ui.playButtons) {
        const active = button.dataset.track === showcase.selected;
        button.setAttribute('aria-pressed', String(active && (playing || showcase.pending)));
        button.textContent = copy(active && showcase.loading ? '载入中…' : active && playing ? '暂停 Ⅱ' : '播放 ▷');
      }
    }
    if (ui.title) {
      ui.title.textContent = showcase.hasSelection ? track.title : copy('选择一首音乐');
    }
    if (ui.version) {
      ui.version.textContent = showcase.hasSelection ? track.version : copy('2 首原创 · 5 个翻唱版本');
    }
    if (ui.volume && Number(ui.volume.value) !== showcaseAudio.volume) {
      ui.volume.value = String(showcaseAudio.volume);
    }
  }

  const bgmLoader = createAudioSourceLoader(bgmAudio, bgmSources, {
    onLoading: (value) => {
      bgm.loading = value;
      syncBgmUI();
    },
    onError: () => {
      bgm.loading = false;
      bgm.pending = false;
      syncBgmUI();
    },
  });

  const showcaseLoader = createAudioSourceLoader(showcaseAudio, showcaseSources, {
    onLoading: (value) => {
      showcase.loading = value;
      setShowcaseStatus(value ? '载入音频，完成后可拖动进度' : '可以点击或拖动进度条');
      syncShowcaseUI();
    },
    onError: () => setShowcaseStatus('载入失败，请再次点击播放重试。'),
  });

  const showcaseProgress = createAudioProgress(showcaseAudio, () => ({
    scrub: document.getElementById('scrub'),
    elapsed: document.getElementById('elapsed'),
    total: document.getElementById('duration'),
  }));

  function pauseShowcase() {
    showcase.pending = false;
    if (!showcaseAudio.paused) showcaseAudio.pause();
    syncShowcaseUI();
  }

  function pauseBgm() {
    bgm.pending = false;
    if (!bgmAudio.paused) bgmAudio.pause();
    syncBgmUI();
  }

  async function playBgm(id = bgm.selected, { toggleIfCurrent = false } = {}) {
    const token = ++bgm.request;
    if (toggleIfCurrent && id === bgm.selected && (!bgmAudio.paused || bgm.pending)) {
      pauseBgm();
      return;
    }
    pauseShowcase();
    bgm.selected = id;
    bgm.pending = true;
    bgm.active = true;
    bgm.dismissed = false;
    syncBgmUI();
    try {
      if ((await bgmLoader.select(id)) && token === bgm.request) {
        await bgmAudio.play();
      }
    } catch {
      // Ignore autoplay rejections cleanly
    }
    if (token === bgm.request) bgm.pending = false;
    syncBgmUI();
  }

  function toggleBgm() {
    return playBgm(bgm.selected, { toggleIfCurrent: true });
  }

  function switchBgmVersion() {
    const idx = BGM_TRACKS.findIndex((t) => t.id === bgm.selected);
    const next = BGM_TRACKS[(idx + 1) % BGM_TRACKS.length];
    if (next) playBgm(next.id, { toggleIfCurrent: false });
  }

  async function playShowcase(id) {
    const token = ++showcase.request;
    if (id === showcase.selected && (!showcaseAudio.paused || showcase.pending)) {
      pauseShowcase();
      return;
    }
    pauseBgm();
    showcase.selected = id;
    showcase.pending = true;
    showcase.hasSelection = true;
    syncShowcaseUI();
    try {
      if ((await showcaseLoader.select(id)) && token === showcase.request) {
        await showcaseAudio.play();
      }
    } catch {
      if (token === showcase.request) setShowcaseStatus('播放失败，请再点击播放。');
    }
    if (token === showcase.request) showcase.pending = false;
    syncShowcaseUI();
  }

  miniToggle.addEventListener('click', () => toggleBgm());
  miniSwitch.addEventListener('click', () => switchBgmVersion());
  mini.querySelector('.mini-close').addEventListener('click', () => {
    bgm.dismissed = true;
    pauseBgm();
  });

  bgmAudio.addEventListener('play', syncBgmUI);
  bgmAudio.addEventListener('pause', syncBgmUI);
  bgmAudio.addEventListener('ended', () => switchBgmVersion());
  bgmAudio.addEventListener('timeupdate', syncBgmProgress);
  bgmAudio.addEventListener('loadedmetadata', syncBgmProgress);

  for (const evt of ['play', 'pause', 'ended']) showcaseAudio.addEventListener(evt, syncShowcaseUI);
  showcaseAudio.addEventListener('error', () => setShowcaseStatus('这个文件暂时无法播放，请切换版本或重试。'));

  addEventListener('site-languagechange', () => {
    syncBgmUI();
    setShowcaseStatus(showcase.statusMessage);
    syncShowcaseUI();
  });

  const api = {
    bgmAudio,
    showcaseAudio,
    toggleBgm,
    switchBgmVersion,
    ensureNavControl() {
      getNavButton();
      syncBgmUI();
    },
    mountMusicPage() {
      const main = document.getElementById('content');
      const toggle = document.getElementById('player-toggle');
      if (!main || !toggle) return () => {};
      if (main.dataset.musicMounted === '1') return showcase.pageMount?.cleanup || (() => {});
      main.dataset.musicMounted = '1';

      const localAudio = document.getElementById('music-audio');
      if (localAudio && localAudio !== showcaseAudio) localAudio.remove();

      const ac = new AbortController();
      const { signal } = ac;
      const playButtons = Array.from(main.querySelectorAll('.play-track'));
      const status = document.getElementById('player-status');
      const title = document.getElementById('now-title');
      const version = document.getElementById('now-version');
      const volume = document.getElementById('volume');

      const cleanup = () => {
        ac.abort();
        // Showcase tracks are bound to /music/; pause showcase when leaving /music/ (BGM stays persistent)
        pauseShowcase();
        if (showcase.pageMount?.main === main) showcase.pageMount = null;
        delete main.dataset.musicMounted;
      };

      showcase.pageMount = { main, toggle, status, title, version, volume, playButtons, cleanup };

      toggle.addEventListener('click', () => playShowcase(showcase.selected), { signal });
      if (volume) {
        volume.value = String(showcaseAudio.volume);
        volume.addEventListener('input', (e) => {
          showcaseAudio.volume = Number(e.target.value);
        }, { signal });
      }
      playButtons.forEach((b) => {
        b.addEventListener('click', () => playShowcase(b.dataset.track), { signal });
      });
      main.querySelectorAll('.track-version').forEach((select) => {
        if (Array.from(select.options).some((o) => o.value === showcase.selected)) {
          select.value = showcase.selected;
          const btn = select.closest('.music-card')?.querySelector('.play-track');
          if (btn) btn.dataset.track = showcase.selected;
        }
        select.addEventListener('change', () => {
          const btn = select.closest('.music-card')?.querySelector('.play-track');
          if (btn) btn.dataset.track = select.value;
          syncShowcaseUI();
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

      showcaseProgress.attach();
      setShowcaseStatus(showcase.statusMessage);
      syncShowcaseUI();
      getNavButton();
      syncBgmUI();
      return cleanup;
    },
  };

  window[KEY] = api;
  api.ensureNavControl();
  return api;
}

export function initBgmControl() {
  getHub().ensureNavControl();
}

export function mountMusicPage() {
  initSiteShell();
  return getHub().mountMusicPage();
}
