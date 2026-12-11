import { createAudioProgress } from './audio-progress.js';
import { createAudioSourceLoader } from './audio-source.js';
(() => {
  const body = document.body;
  const canvas = document.getElementById('cosmos');
  const ctx = canvas.getContext('2d');
  const audio = document.getElementById('music-audio');
  const dialog = document.getElementById('detail');
  const enterBtn = document.getElementById('enter-portal');
  const leaveBtn = document.getElementById('leave-portal');
  const loreBtn = document.getElementById('open-lore');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = media.matches, paused = false, ready = false;
  let start = performance.now(), lastFrame = 0, elapsed = 0, w = 0, h = 0, stars = [];
  let lastTick = performance.now(), track = 'galaxy-no-iro', lastFocus = null;
  const introLength = 7200;
  const status = document.getElementById('live-status');
  const progress = document.querySelector('.progress i');
  const sources = {'galaxy-no-iro':{src:'assets/galaxy-no-iro.mp3',type:'audio/mpeg'}, inspiration:{src:'assets/inspiration.m4a',type:'audio/mp4'}};
  let audioLoading = false, playbackPending = false, playbackRequest = 0;
  const safeSession = {
    get(){try{return sessionStorage.getItem('fb7-lilies-seen-v3')==='1'}catch{return false}},
    set(){try{sessionStorage.setItem('fb7-lilies-seen-v3','1')}catch{}}
  };

  function setView(view) {
    body.dataset.view = view;
    if (enterBtn) enterBtn.setAttribute('aria-expanded', String(view === 'directory'));
  }

  function finish() {
    ready = true;
    body.dataset.phase = 'ready';
    body.classList.add('appearing', 'threading');
    body.classList.remove('greeting');
    progress.style.width = '100%';
    status.textContent = '首页已展开。';
    safeSession.set();
  }

  function replay() {
    if (dialog.open) dialog.close();
    setView('portal');
    ready = false;
    elapsed = 0;
    start = performance.now();
    lastTick = start;
    body.dataset.phase = 'intro';
    body.classList.remove('appearing', 'threading', 'greeting');
    progress.style.width = '0';
    status.textContent = '重新播放 Lilies 的相遇。';
    if (reduced) { finish(); return; }
    requestAnimationFrame(() => body.classList.add('appearing'));
  }

  body.classList.toggle('reduced', reduced);
  document.getElementById('skip').addEventListener('click', () => {
    finish();
    enterBtn.focus({ preventScroll: true });
  });
  document.getElementById('replay').addEventListener('click', () => {
    paused = false;
    body.classList.remove('paused');
    updateMotion();
    replay();
  });

  enterBtn.addEventListener('click', () => {
    if (!ready) finish();
    setView('directory');
    const firstLink = document.querySelector('.directory-row');
    if (firstLink) firstLink.focus({ preventScroll: true });
  });

  leaveBtn.addEventListener('click', () => {
    setView('portal');
    enterBtn.focus({ preventScroll: true });
  });

  function updateMotion() {
    const b = document.getElementById('motion');
    b.textContent = paused ? '继续动效' : reduced ? '启用动效' : '暂停动效';
    b.setAttribute('aria-pressed', String(paused || reduced));
  }

  document.getElementById('motion').addEventListener('click', () => {
    if (reduced) { reduced = false; body.classList.remove('reduced'); paused = false; }
    else paused = !paused;
    body.classList.toggle('paused', paused);
    updateMotion();
  });

  media.addEventListener('change', e => {
    reduced = e.matches;
    body.classList.toggle('reduced', reduced);
    if (reduced) finish();
    updateMotion();
  });

  document.addEventListener('visibilitychange', () => { lastTick = performance.now(); });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || dialog.open) return;
    if (!ready) {
      finish();
      enterBtn.focus({ preventScroll: true });
    } else if (body.dataset.view === 'directory') {
      setView('portal');
      enterBtn.focus({ preventScroll: true });
    }
  });

  const image = document.getElementById('lilies');
  image.addEventListener('error', () => {
    finish();
    status.textContent = '角色图暂时无法载入，仍可使用作品入口。';
  });

  function resize() {
    w = innerWidth;
    h = Math.max(innerHeight, document.getElementById('main').offsetHeight);
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = Array.from({ length: w < 760 ? 100 : 230 }, () => ({
      x: Math.random(), y: Math.random(),
      r: Math.random() * 1.1 + .2, a: Math.random() * .5 + .1,
      phase: Math.random() * 6.28
    }));
  }
  resize();
  addEventListener('resize', resize);

  let px = 0, py = 0;
  addEventListener('pointermove', e => { px = (e.clientX / w - .5) * 2; py = (e.clientY / h - .5) * 2; }, { passive: true });

  function draw(t) {
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    const time = reduced ? 0 : t * .00014;
    for (const s of stars) {
      const x = s.x * w + (reduced ? 0 : px * (s.r * 6));
      const y = s.y * h + Math.sin(time + s.phase) * 6;
      const alpha = s.a * (.75 + .25 * Math.sin(time * 3 + s.phase));
      ctx.fillStyle = `rgba(206,199,232,${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.r > 1.15) {
        ctx.strokeStyle = `rgba(191,178,217,${alpha * .35})`;
        ctx.beginPath();
        ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y);
        ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4);
        ctx.stroke();
      }
    }
    const cx = w * (ready ? .65 : .5), cy = h * .48, rx = w * .34, ry = h * .30;
    for (let ring = 0; ring < 3; ring++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-.42 + ring * .08);
      ctx.strokeStyle = `rgba(${ring === 1 ? '128,187,210' : '171,135,204'},${.045 + ring * .01})`;
      ctx.lineWidth = .7;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * (1 + ring * .17), ry * (.5 + ring * .12), 0, 0, Math.PI * 2);
      ctx.stroke();
      const a = time * (ring === 1 ? -.28 : .2) + ring * 2.4;
      ctx.fillStyle = ring === 1 ? '#a3d4e5' : '#d9b4ed';
      ctx.shadowBlur = 12;
      ctx.shadowColor = ctx.fillStyle;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rx * (1 + ring * .17), Math.sin(a) * ry * (.5 + ring * .12), 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function frame(t) {
    const dt = Math.min(t - lastTick, 100);
    lastTick = t;
    if (!document.hidden && !paused) {
      if (!ready && !reduced) {
        elapsed += dt;
        body.classList.toggle('appearing', elapsed > 100);
        body.classList.toggle('threading', elapsed > 1300);
        body.classList.toggle('greeting', elapsed > 2100 && elapsed < 5900);
        progress.style.width = Math.min(elapsed / introLength * 100, 100) + '%';
        if (elapsed >= introLength) finish();
      }
      if (t - lastFrame > 32) { draw(t); lastFrame = t; }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (reduced || safeSession.get()) finish();
  updateMotion();

  function updateAudio() {
    const playing = !audio.paused;
    body.dataset.playing = String(playing);
    const button = document.getElementById('sound');
    button.setAttribute('aria-pressed', String(playing || playbackPending));
    document.getElementById('sound-label').textContent = audioLoading ? '载入音乐…' : playing ? '音乐播放中' : '开启音乐';
  }
  const audioSource = createAudioSourceLoader(audio, sources, {
    onLoading: loading => { audioLoading = loading; updateAudio(); },
    onError: () => { status.textContent = '音乐载入失败，请稍后重试。'; }
  });
  async function toggleAudio(selected = track) {
    const request = ++playbackRequest;
    if (selected === track && (!audio.paused || playbackPending)) {
      playbackPending = false;
      audio.pause();
      updateAudio();
      return;
    }
    track = selected;
    playbackPending = true;
    updateAudio();
    try {
      if (await audioSource.select(selected) && request === playbackRequest) await audio.play();
    } catch {
      if (request === playbackRequest) status.textContent = '暂时无法播放音乐，请稍后重试。';
    }
    if (request === playbackRequest) playbackPending = false;
    updateAudio();
  }
  document.getElementById('sound').addEventListener('click', () => toggleAudio());
  ['play', 'pause', 'ended'].forEach(e => audio.addEventListener(e, updateAudio));
  createAudioProgress(audio, () => ({ scrub: null, elapsed: null, total: null }));

  loreBtn.addEventListener('click', () => {
    if (!ready) finish();
    lastFocus = loreBtn;
    if (!dialog.open) dialog.showModal();
    document.getElementById('close').focus();
  });
  document.getElementById('close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    if (lastFocus instanceof HTMLElement) lastFocus.focus({ preventScroll: true });
  });
})();
