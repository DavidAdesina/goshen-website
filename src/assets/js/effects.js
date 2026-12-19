/*
 * Light effects drawn on a <canvas> over the page-top scene.
 *
 *   motes   floating specks of golden light (home, over the cream banner, so deep golds)
 *   embers  sparks rising from the vigil fire (Word & Prayer)
 *   confetti festive pieces in the church colours drifting down (bright home page)
 *
 * Loaded only when the visitor's device allows motion and is not in data-saver mode.
 * Particle count scales with screen size; drawing stops when the scene is off screen
 * or the tab is hidden, so it never drains a phone's battery in the background.
 */
(function () {
  'use strict';

  var PRESETS = {
    motes: { density: 1 / 16000, max: 70, colors: ['#D4A32C', '#E9C76A', '#B8861A'], size: [1.5, 4.5], rise: [0.08, 0.3], sway: 0.35, life: [500, 900], from: 'anywhere' },
    confetti: { density: 1 / 24000, max: 48, colors: ['#D4A32C', '#173B80', '#2A55A8', '#F0C75E', '#0F2C66'], size: [5, 10], fall: [0.35, 0.9], sway: 0.8, confetti: true },
    embers: { density: 1 / 14000, max: 80, colors: ['#F0C75E', '#D4A32C', '#FFE7A0'], size: [1.2, 3.6], rise: [0.5, 1.4], sway: 0.9, life: [160, 320], from: 'fire' }
  };

  function rand(a, b) { return a + Math.random() * (b - a); }

  /* Pre-draw one soft glowing dot per colour, then stamp it (much cheaper than gradients every frame). */
  function sprite(color) {
    var c = document.createElement('canvas');
    c.width = c.height = 32;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    return c;
  }

  function start(canvas) {
    var preset = PRESETS[canvas.getAttribute('data-fx')];
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!preset || !ctx) return;

    var sprites = preset.confetti ? [] : preset.colors.map(sprite);
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var small = window.matchMedia('(max-width: 700px)').matches;
    var W = 0, H = 0, particles = [], running = false, visible = true, frame = 0;

    function spawnConfetti(p, initial) {
      p.x = rand(0, W);
      p.y = initial ? rand(-H, H) : rand(-40, -10);
      p.w = rand(preset.size[0], preset.size[1]);
      p.h = p.w * rand(0.4, 0.7);
      p.vy = rand(preset.fall[0], preset.fall[1]);
      p.phase = rand(0, Math.PI * 2);
      p.spin = rand(-0.04, 0.04);
      p.angle = rand(0, Math.PI);
      p.color = preset.colors[(Math.random() * preset.colors.length) | 0];
      return p;
    }

    function spawn(p, initial) {
      if (preset.confetti) return spawnConfetti(p, initial);
      p.x = preset.from === 'fire' ? W * rand(0.62, 0.98) : rand(0, W);
      p.y = initial ? rand(0, H) : H + rand(0, 20);
      p.r = rand(preset.size[0], preset.size[1]);
      p.vy = rand(preset.rise[0], preset.rise[1]);
      p.phase = rand(0, Math.PI * 2);
      p.life = 0;
      p.max = rand(preset.life[0], preset.life[1]);
      p.img = sprites[(Math.random() * sprites.length) | 0];
      return p;
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.min(preset.max, Math.round(W * H * preset.density)) * (small ? 0.55 : 1);
      particles = [];
      for (var i = 0; i < count; i++) particles.push(spawn({}, true));
    }

    function tickConfetti() {
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        p.y += p.vy;
        p.angle += p.spin;
        p.x += Math.sin((frame + p.phase * 60) / 50) * preset.sway * 0.5;
        if (p.y > H + 20) { spawnConfetti(p, false); continue; }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(1, Math.cos(frame / 30 + p.phase)); // the "flip" as each piece turns over
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
    }

    function tick() {
      if (!running) return;
      frame++;
      ctx.clearRect(0, 0, W, H);
      if (preset.confetti) { tickConfetti(); requestAnimationFrame(tick); return; }
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        p.life++;
        p.y -= p.vy;
        p.x += Math.sin((frame + p.phase * 60) / 60) * preset.sway * 0.4;
        var t = p.life / p.max;
        if (t >= 1 || p.y < -10) { spawn(p, false); continue; }
        ctx.globalAlpha = Math.sin(t * Math.PI) * 0.9;
        var s = p.r * 4;
        ctx.drawImage(p.img, p.x - s / 2, p.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(tick);
    }

    function update() {
      var should = visible && !document.hidden;
      if (should && !running) { running = true; requestAnimationFrame(tick); }
      if (!should) running = false;
    }

    resize();
    if ('ResizeObserver' in window) {
      var resizeObserver = new ResizeObserver(function () { resize(); });
      resizeObserver.observe(canvas);
    }
    if ('IntersectionObserver' in window) {
      var viewObserver = new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; update(); });
      viewObserver.observe(canvas);
    }
    document.addEventListener('visibilitychange', update);
    update();
  }

  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    Array.prototype.forEach.call(document.querySelectorAll('canvas[data-fx]'), start);
  } catch (err) {
    if (window.console) console.warn('[goshen] effects skipped:', err);
  }
})();
