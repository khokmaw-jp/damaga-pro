const CLOSED_PAGE = `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <meta name="theme-color" content="#111722">
  <title>MOJIRA RUN</title>
  <style>
    :root {
      color-scheme: dark;
      font-family: ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace;
      --ink: #111722;
      --cream: #f4e8c1;
      --sage: #9aaf91;
      --coral: #df725d;
      --mist: #a9b8c8;
    }
    * { box-sizing: border-box; }
    html, body { width: 100%; min-height: 100%; margin: 0; overflow: hidden; background: var(--ink); }
    body { min-height: 100svh; color: var(--cream); touch-action: manipulation; user-select: none; }
    main { position: relative; width: 100vw; height: 100svh; min-height: 420px; isolation: isolate; }
    canvas { display: block; width: 100%; height: 100%; image-rendering: auto; }
    .topbar { position: absolute; z-index: 2; inset: max(22px, env(safe-area-inset-top)) clamp(20px, 4vw, 64px) auto; display: flex; align-items: flex-start; justify-content: space-between; pointer-events: none; text-shadow: 0 2px 0 rgba(8, 13, 24, .5); }
    h1 { margin: 0; color: var(--cream); font-size: clamp(24px, 4.8vw, 72px); line-height: .92; letter-spacing: .05em; }
    h1 span { color: var(--coral); }
    .score { color: var(--sage); font-size: clamp(14px, 1.7vw, 24px); font-weight: 800; letter-spacing: .08em; }
    .status { position: absolute; z-index: 3; left: 50%; bottom: max(24px, env(safe-area-inset-bottom)); translate: -50% 0; width: min(90vw, 560px); text-align: center; }
    .message { min-height: 1.5em; margin: 0 0 12px; color: var(--mist); font-size: clamp(12px, 1.4vw, 18px); letter-spacing: .08em; text-shadow: 0 2px 0 rgba(8, 13, 24, .65); }
    .action { appearance: none; border: 2px solid var(--sage); background: rgba(17, 23, 34, .82); color: var(--cream); padding: 12px 20px; border-radius: 4px; font: inherit; font-size: clamp(13px, 1.4vw, 17px); font-weight: 800; letter-spacing: .08em; cursor: pointer; box-shadow: 0 4px 0 rgba(6, 10, 18, .55); backdrop-filter: blur(6px); }
    .action:hover { border-color: var(--cream); transform: translateY(-1px); }
    .action:active { transform: translateY(2px); box-shadow: 0 2px 0 rgba(6, 10, 18, .55); }
    .action:focus-visible { outline: 3px solid var(--coral); outline-offset: 4px; }
    .action[hidden] { display: none; }
    .hint { display: block; margin-top: 10px; color: rgba(244, 232, 193, .7); font-size: 11px; letter-spacing: .06em; }
    .loading { position: absolute; z-index: 4; inset: 0; display: grid; place-items: center; background: var(--ink); color: var(--mist); letter-spacing: .12em; transition: opacity .3s ease; }
    .loading[hidden] { display: none; }
    @media (max-width: 640px) {
      main { min-height: 360px; }
      .topbar { inset-inline: 18px; }
      h1 { max-width: 7ch; }
      .status { bottom: max(16px, env(safe-area-inset-bottom)); }
      .hint { display: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .action { transition: none; }
    }
  </style>
</head>
<body>
  <main>
    <canvas id="game" aria-label="Mojiraが障害物を飛び越えるランゲーム"></canvas>
    <div class="topbar">
      <h1>MOJIRA <span>RUN</span></h1>
      <div class="score" id="score">SCORE 00000</div>
    </div>
    <div class="status" aria-live="polite">
      <p class="message" id="message">夕暮れの向こうまで、もうひと走り。</p>
      <button class="action" id="action" type="button">SPACE / TAP TO START</button>
      <small class="hint">SPACE・↑・TAP でジャンプ</small>
    </div>
    <div class="loading" id="loading">LOADING...</div>
  </main>
  <script>
    (() => {
      const ASSET_URLS = {
        background: '__BACKGROUND_DATA_URI__',
        sprites: '__SPRITES_DATA_URI__',
        obstacles: '__OBSTACLES_DATA_URI__',
        terrain: '__TERRAIN_DATA_URI__'
      };
      const canvas = document.getElementById('game');
      const ctx = canvas.getContext('2d');
      const scoreEl = document.getElementById('score');
      const messageEl = document.getElementById('message');
      const actionEl = document.getElementById('action');
      const loadingEl = document.getElementById('loading');
      const images = {};
      const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const state = {
        mode: 'loading', score: 0, best: Number(localStorage.getItem('mojira-best') || 0),
        elapsed: 0, lastTime: 0, spawnIn: 1.4, speed: 330, terrainX: 0,
        width: 0, height: 0, groundY: 0, obstacles: []
      };
      const player = { x: 0, y: 0, width: 112, height: 112, velocityY: 0, grounded: true, frame: 6 };

      function loadImage(name, src) {
        return new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => { images[name] = image; resolve(); };
          image.onerror = reject;
          image.src = src;
        });
      }

      function resize() {
        const ratio = Math.min(devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        canvas.width = Math.max(1, Math.round(rect.width * ratio));
        canvas.height = Math.max(1, Math.round(rect.height * ratio));
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        state.width = rect.width;
        state.height = rect.height;
        state.groundY = rect.height * (rect.width < 640 ? 0.72 : 0.76);
        player.width = Math.max(82, Math.min(124, rect.width * 0.09));
        player.height = player.width;
        player.x = Math.max(34, rect.width * 0.14);
        if (player.grounded || state.mode !== 'running') player.y = state.groundY - player.height;
      }

      function reset() {
        state.score = 0;
        state.elapsed = 0;
        state.spawnIn = 1.25;
        state.speed = Math.max(300, state.width * 0.25);
        state.terrainX = 0;
        state.obstacles = [];
        player.velocityY = 0;
        player.grounded = true;
        player.y = state.groundY - player.height;
        player.frame = 6;
        updateScore();
      }

      function start() {
        reset();
        state.mode = 'running';
        state.lastTime = performance.now();
        actionEl.hidden = true;
        messageEl.textContent = '';
      }

      function jump() {
        if (state.mode === 'ready') return start();
        if (state.mode === 'over') return start();
        if (!player.grounded || state.mode !== 'running') return;
        player.velocityY = -Math.max(660, state.height * 0.82);
        player.grounded = false;
      }

      function spawnObstacle() {
        const type = Math.floor(Math.random() * 4);
        const scale = state.width < 640 ? 0.78 : 1;
        const sizes = [72, 112, 126, 118];
        const widths = [72, 104, 138, 102];
        state.obstacles.push({
          type,
          x: state.width + 60,
          width: widths[type] * scale,
          height: sizes[type] * scale
        });
        state.spawnIn = 1.15 + Math.random() * 1.25 - Math.min(state.elapsed / 90, 0.32);
      }

      function updateScore() {
        scoreEl.textContent = 'SCORE ' + String(Math.floor(state.score)).padStart(5, '0');
      }

      function collide(obstacle) {
        const px = player.x + player.width * 0.25;
        const py = player.y + player.height * 0.2;
        const pw = player.width * 0.52;
        const ph = player.height * 0.68;
        const ox = obstacle.x + obstacle.width * 0.22;
        const oy = state.groundY - obstacle.height + obstacle.height * 0.18;
        const ow = obstacle.width * 0.56;
        const oh = obstacle.height * 0.75;
        return px < ox + ow && px + pw > ox && py < oy + oh && py + ph > oy;
      }

      function gameOver() {
        state.mode = 'over';
        player.frame = 7;
        state.best = Math.max(state.best, Math.floor(state.score));
        localStorage.setItem('mojira-best', String(state.best));
        messageEl.textContent = '記録 ' + String(Math.floor(state.score)).padStart(5, '0') + '　BEST ' + String(state.best).padStart(5, '0');
        actionEl.textContent = 'もう一度走る';
        actionEl.hidden = false;
      }

      function update(delta) {
        if (state.mode !== 'running') return;
        state.elapsed += delta;
        state.score += delta * 14;
        state.speed += delta * 4.2;
        state.terrainX = (state.terrainX + state.speed * delta) % state.width;
        state.spawnIn -= delta;
        if (state.spawnIn <= 0) spawnObstacle();

        player.velocityY += Math.max(1780, state.height * 2.15) * delta;
        player.y += player.velocityY * delta;
        if (player.y >= state.groundY - player.height) {
          player.y = state.groundY - player.height;
          player.velocityY = 0;
          player.grounded = true;
        }
        player.frame = player.grounded ? Math.floor(state.elapsed * 10) % 4 : (player.velocityY < 0 ? 4 : 5);

        for (const obstacle of state.obstacles) obstacle.x -= state.speed * delta;
        state.obstacles = state.obstacles.filter((obstacle) => obstacle.x + obstacle.width > -30);
        if (state.obstacles.some(collide)) gameOver();
        updateScore();
      }

      function drawCover(image, x, y, width, height) {
        const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
        const sw = width / scale;
        const sh = height / scale;
        const sx = (image.naturalWidth - sw) / 2;
        const sy = (image.naturalHeight - sh) / 2;
        ctx.drawImage(image, sx, sy, sw, sh, x, y, width, height);
      }

      function drawTerrain() {
        const image = images.terrain;
        const tileWidth = Math.max(state.width, 900);
        const terrainHeight = state.height - state.groundY + 18;
        const offset = reducedMotion ? 0 : -(state.terrainX % tileWidth);
        ctx.drawImage(image, offset, state.groundY - 8, tileWidth, terrainHeight);
        ctx.drawImage(image, offset + tileWidth, state.groundY - 8, tileWidth, terrainHeight);
      }

      function drawPlayer() {
        const image = images.sprites;
        const frameWidth = image.naturalWidth / 8;
        ctx.drawImage(image, frameWidth * player.frame, 0, frameWidth, image.naturalHeight, player.x, player.y, player.width, player.height);
      }

      function drawObstacle(obstacle) {
        const image = images.obstacles;
        const frameWidth = image.naturalWidth / 4;
        ctx.drawImage(image, frameWidth * obstacle.type, 0, frameWidth, image.naturalHeight, obstacle.x, state.groundY - obstacle.height, obstacle.width, obstacle.height);
      }

      function draw() {
        if (!images.background) return;
        ctx.clearRect(0, 0, state.width, state.height);
        drawCover(images.background, 0, 0, state.width, state.height);
        const veil = ctx.createLinearGradient(0, 0, 0, state.height);
        veil.addColorStop(0, 'rgba(6,12,24,.06)');
        veil.addColorStop(1, 'rgba(6,12,24,.24)');
        ctx.fillStyle = veil;
        ctx.fillRect(0, 0, state.width, state.height);
        drawTerrain();
        for (const obstacle of state.obstacles) drawObstacle(obstacle);
        drawPlayer();
      }

      function loop(now) {
        const delta = Math.min((now - state.lastTime) / 1000 || 0, 0.034);
        state.lastTime = now;
        update(delta);
        draw();
        requestAnimationFrame(loop);
      }

      function handleKey(event) {
        if (!['Space', 'ArrowUp', 'KeyW'].includes(event.code)) return;
        event.preventDefault();
        jump();
      }

      addEventListener('resize', resize);
      addEventListener('keydown', handleKey, { passive: false });
      canvas.addEventListener('pointerdown', jump);
      actionEl.addEventListener('click', start);
      document.addEventListener('visibilitychange', () => { state.lastTime = performance.now(); });

      Promise.all(Object.entries(ASSET_URLS).map(([name, src]) => loadImage(name, src)))
        .then(() => {
          resize();
          reset();
          state.mode = 'ready';
          loadingEl.hidden = true;
          requestAnimationFrame(loop);
        })
        .catch(() => {
          loadingEl.textContent = 'ゲームを読み込めませんでした。再読み込みしてください。';
        });
    })();
  </script>
</body>
</html>`;

export default {
  async fetch(request) {
    const body = request.method === 'HEAD' ? null : CLOSED_PAGE;
    return new Response(body, {
      status: 410,
      statusText: 'Gone',
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer'
      }
    });
  }
};
