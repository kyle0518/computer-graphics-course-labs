'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const flat = byId('flat');
  const webgl = byId('webgl');
  const board = byId('board');
  const play = byId('play');
  const resume = byId('resume');
  const assist = byId('assist');
  const view = byId('view');
  const prompt = byId('prompt');
  const game = SnakeGame.create();
  const camera = { close: false, yaw: 0, pitch: 0, time: 0 };
  const requestedView = new URLSearchParams(location.search).get('view');
  const procedural = document.documentElement.dataset.renderer === 'procedural' || requestedView === 'procedural';
  const legacy = typeof GameRenderer === 'undefined' ? null : GameRenderer;
  let renderer = null;
  const bestKey = 'fox-snake.best.v1';
  const saveKey = 'fox-snake.paused.v1';
  let savedRound = null;
  let best = 0;
  let deferred = false;
  let use3D = false;
  let lastFrame = 0;
  let pendingFrame = null;

  try {
    savedRound = SnakeGame.restore(localStorage.getItem(saveKey));
    const saved = Number(localStorage.getItem(bestKey));
    if (Number.isInteger(saved) && saved > 0 && saved <= SnakeGame.size ** 2 - 3) best = saved;
  } catch {
    // In a storage-restricted tab, keep a session-only score.
  }

  function checkpoint() {
    // Store on pause/page exit, never on the animation hot path.
    try { localStorage.setItem(saveKey, SnakeGame.snapshot(game)); }
    catch { /* Playing does not require storage. */ }
  }

  function discardCheckpoint() {
    savedRound = null;
    try { localStorage.removeItem(saveKey); }
    catch { /* Storage may be disabled. */ }
  }

  function paintFlat() {
    const ctx = flat.getContext('2d');
    const unit = flat.width / SnakeGame.size;
    const center = cell => SnakeGame.coords(cell).map(n => (n + 0.5) * unit);
    const circle = (x, y, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const polygon = (color, points) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
    };
    const sky = ctx.createLinearGradient(0, 0, flat.width * 0.55, flat.height);
    sky.addColorStop(0, '#17233f');
    sky.addColorStop(1, '#304c6a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, flat.width, flat.height);
    for (let i = 0; i < SnakeGame.size ** 2; i++) {
      const [x, y] = center(i);
      ctx.strokeStyle = '#97bde126';
      ctx.strokeRect(x - unit / 2, y - unit / 2, unit, unit);
      if (i % 3 === 1) circle(x + i % 17 - 9, y - i % 23, i % 4 === 0 ? 2 : 1.2, '#c3d8ff88');
    }
    for (let i = game.body.length - 1; i > 0; i--) {
      const [x, y] = center(game.body[i]);
      const r = unit * (0.26 + 0.09 * (1 - i / game.body.length));
      polygon('#ffd073', [[x - r, y], [x, y - r], [x + r, y], [x, y + r]]);
      polygon('#ffebac', [[x - r, y], [x, y - r], [x + r, y]]);
    }
    if (game.rose !== null) {
      const [x, y] = center(game.rose);
      circle(x, y, unit * 0.43, '#ff839132');
      polygon('#8cdaaa', [[x, y + 24], [x + 9, y + 11], [x + 25, y + 12], [x + 15, y + 23]]);
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * 2 / 5;
        circle(x + Math.cos(angle) * 12, y - 4 + Math.sin(angle) * 12, 13, '#fb6572');
      }
      circle(x, y - 4, 11, '#bf3559');
      circle(x - 2, y - 6, 5, '#ffd7a0');
    }
    ctx.save();
    ctx.translate(...center(game.body[0]));
    ctx.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[game.direction]);
    polygon('#ff984f', [[0, -34], [29, 1], [30, 31], [9, 20], [-9, 20], [-30, 31], [-29, 1]]);
    polygon('#ffe6ba', [[0, -30], [29, 2], [15, 12], [0, -12], [-15, 12], [-29, 2]]);
    circle(-14, -1, 3.5, '#1e2238');
    circle(14, -1, 3.5, '#1e2238');
    circle(0, -29, 5.5, '#1e2238');
    ctx.restore();
  }

  function switchToFlat(message) {
    view.disabled = true;
    use3D = camera.close = false;
    delete webgl.dataset.renderer;
    byId('view-note').textContent = message;
    render();
  }

  function render() {
    resume.hidden = game.phase !== 'ready' || !savedRound;
    if (!resume.hidden) resume.textContent = `載入上局 · ${savedRound.score} 朵`;
    const running = game.phase === 'running';
    if (!game.assisted && game.score > best) {
      best = game.score;
      try { localStorage.setItem(bestKey, String(best)); } catch { /* session score */ }
    }
    byId('current-score').textContent = game.score;
    byId('best-score').textContent = best;
    const state = {
      ready: '準備出發', paused: '已暫停', running: '尋找玫瑰',
      lost: game.reason === 'wall' ? '撞到邊界' : '撞到星尾', won: '星球開滿玫瑰！',
    }[game.phase];
    const status = state + (game.assisted ? ' · 練習局' : '');
    if (byId('status').textContent !== status) byId('status').textContent = status;
    play.textContent = { ready: '開始遊戲', paused: '繼續', running: '暫停', lost: '再玩一局', won: '再玩一局' }[game.phase];
    prompt.hidden = running;
    prompt.textContent = game.phase === 'ready' ? '第一朵玫瑰就在右方' : state + ' · ' + game.score + ' 朵';
    assist.disabled = ['won', 'lost'].includes(game.phase);
    assist.setAttribute('aria-pressed', String(game.autopilot));
    assist.textContent = game.autopilot ? '自動中' : '自動';
    view.textContent = deferred ? '載入 3D' : use3D ? (camera.close ? '跟隨視角' : '全景視角') : '平面視角';
    flat.hidden = use3D && !camera.close;
    flat.classList.toggle('mini', use3D && camera.close);
    webgl.hidden = !use3D;
    if (!flat.hidden) paintFlat();
    if (use3D) drawWebGL();
  }

  let lastRender = 0;
  function drawWebGL() {
    try {
      renderer.render(game, camera);
      lastRender = camera.time;
    } catch (error) {
      // The animated plane can also trigger a draw between board updates.
      console.warn('WebGL renderer unavailable:', error);
      switchToFlat('立體畫面無法顯示，已切換平面模式。');
    }
  }

  function tick(now) {
    pendingFrame = null;
    if (game.phase !== 'running') return;
    const delta = Math.max(0, Math.min(now - lastFrame, 500));
    lastFrame = now;
    const before = game.body[0];
    SnakeGame.advance(game, delta);
    if (game.phase !== 'running') discardCheckpoint();
    camera.time += delta;
    if (before !== game.body[0] || game.phase !== 'running') render();
    // Only the orbiting plane moves between steps. Avoid redrawing the
    // shadow map at the monitor's refresh rate for that decoration alone.
    else if (use3D && !procedural && camera.time - lastRender >= 1000 / 30) drawWebGL();
    if (game.phase === 'running') pendingFrame = requestAnimationFrame(tick);
  }

  function refresh() {
    if (pendingFrame !== null) cancelAnimationFrame(pendingFrame);
    pendingFrame = null;
    render();
    if (game.phase === 'running') {
      lastFrame = performance.now();
      pendingFrame = requestAnimationFrame(tick);
    }
  }

  function steer(direction) {
    if (game.phase === 'ready') {
      discardCheckpoint();
      SnakeGame.toggle(game);
      refresh();
    }
    SnakeGame.turn(game, direction);
  }

  function pause() {
    if (game.phase === 'running') {
      SnakeGame.toggle(game);
      checkpoint();
      refresh();
    }
  }

  play.onclick = () => {
    if (game.phase === 'running') return pause();
    if (game.phase === 'ready') discardCheckpoint();
    SnakeGame.toggle(game);
    refresh();
  };
  resume.onclick = () => {
    if (!savedRound || game.phase !== 'ready') return;
    Object.assign(game, savedRound);
    savedRound = null;
    refresh();
    play.focus();
  };
  assist.onclick = () => {
    SnakeGame.assist(game);
    if (game.phase === 'paused') checkpoint();
    render();
  };
  byId('reset').onclick = () => {
    discardCheckpoint();
    Object.assign(game, SnakeGame.create());
    refresh();
  };
  view.onclick = () => {
    if (deferred) return load3D();
    if (!use3D) use3D = true;
    else if (!camera.close) camera.close = true;
    else use3D = camera.close = false;
    camera.yaw = camera.pitch = 0;
    render();
  };
  document.querySelectorAll('[data-turn]').forEach(button => {
    button.onclick = () => steer(button.dataset.turn);
  });
  const keys = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
    arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    // Space belongs to a focused button or link; the global shortcut is for the board.
    if (key === ' ' && event.target.closest?.('button, a, input, select, textarea')) return;
    const controls = { ' ': play, c: assist, v: view, r: byId('reset') };
    if (!Object.hasOwn(keys, key) && !Object.hasOwn(controls, key)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (Object.hasOwn(keys, key)) steer(keys[key]);
    else controls[key].click();
  });
  window.addEventListener('blur', pause);
  window.addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  let pointer = null;
  board.onpointerdown = event => {
    if (!event.isPrimary) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    board.setPointerCapture(event.pointerId);
  };
  board.onpointermove = event => {
    if (pointer?.id !== event.pointerId || event.pointerType !== 'mouse' || !camera.close) return;
    camera.yaw = Math.max(-35, Math.min(35, camera.yaw + (event.clientX - pointer.x) * 0.1));
    camera.pitch = Math.max(-10, Math.min(10, camera.pitch + (event.clientY - pointer.y) * 0.1));
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    render();
  };
  board.onpointerup = event => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    pointer = null;
    if (camera.close && event.pointerType === 'mouse') return;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  };
  board.onpointercancel = () => { pointer = null; };

  render();
  if (!procedural && !legacy) {
    view.hidden = byId('view-key').hidden = true;
    view.parentElement.classList.add('flat-only');
    byId('view-note').textContent = '平面版 · 支援完整遊戲規則。';
    return;
  }
  if (location.protocol === 'file:') {
    byId('view-note').textContent = '平面模式 · 透過本機 HTTP 伺服器可載入 3D。';
    return;
  }

  let contextLost = false;
  webgl.addEventListener('webglcontextlost', () => {
    contextLost = true;
    switchToFlat('WebGL 連線中斷，已保留本局並切換為平面模式。');
  });

  async function load3D() {
    deferred = false;
    view.disabled = true;
    byId('view-note').textContent = '正在載入 3D，可先用平面模式遊玩。';
    render();
    try {
      if (procedural) {
        const { createPlanet } = await import('./renderer/planet.mjs');
        renderer = createPlanet(webgl, SnakeGame.size);
      } else {
        await legacy.init(webgl);
        renderer = legacy;
      }
      if (contextLost) return;
      view.disabled = false;
      // Loading never interrupts a round already in motion.
      use3D = game.phase === 'ready' || game.phase === 'paused';
      byId('view-note').textContent = procedural
        ? 'WebGL 即時繪製 · 全景、跟隨、平面三種視角。所有立體模型由程式生成。'
        : '全景、跟隨、平面三種視角。跟隨時可用滑鼠拖曳，右上角顯示地圖。';
      render();
    } catch (error) {
      console.warn('WebGL setup failed:', error);
      switchToFlat('此裝置無法載入 WebGL 2，已切換為平面模式。');
    }
  }

  const legacyDeferred = !procedural && (
    matchMedia('(max-width: 790px), (pointer: coarse)').matches || navigator.connection?.saveData
  );
  if (requestedView === '2d' || legacyDeferred) {
    deferred = true;
    view.disabled = false;
    byId('view-note').textContent = procedural
      ? '已選擇平面模式。按「載入 3D」可開啟 WebGL 視角。'
      : '平面模式已就緒。需要立體視角時按「載入 3D」（約 26 MiB）。';
    render();
  } else load3D();
})();
