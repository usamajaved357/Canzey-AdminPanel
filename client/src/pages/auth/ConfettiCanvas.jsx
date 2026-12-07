import React, { useEffect, useRef } from 'react';

const COLORS = ['#EA948A', '#191919', '#FFFFFF', '#D97A70', '#F2C14E', '#F2B8B0'];
const BURST_EVERY_MS = 3800;
const PER_CANNON = 46;
const GRAVITY = 0.32;

/**
 * Confetti cannons at the bottom corners of the parent: each burst shoots up,
 * slows under gravity, then flutters down and drops out of the bottom.
 * Pauses when the tab is hidden; does nothing for prefers-reduced-motion.
 */
const ConfettiCanvas = () => {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    const ctx = canvas.getContext('2d');
    let W = 0;
    let H = 0;
    let raf = 0;
    let lastBurst = performance.now() - BURST_EVERY_MS + 500;
    let last = performance.now();
    const pieces = [];
    const rand = (a, b) => a + Math.random() * (b - a);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const burst = () => {
      [0.07, 0.93].forEach((at) => {
        const dir = at < 0.5 ? 1 : -1;
        for (let i = 0; i < PER_CANNON; i += 1) {
          const peak = rand(0.38, 0.92) * H;              // how high this piece climbs
          const vy = -Math.sqrt(2 * GRAVITY * peak) * rand(0.95, 1.08);
          const round = Math.random() < 0.28;
          const size = rand(5, 9);
          pieces.push({
            x: W * at + rand(-14, 14),
            y: H + rand(4, 20),
            vx: dir * rand(1.2, 7.5),
            vy,
            w: round ? size : rand(4, 6.5),
            h: round ? size : rand(11, 20),
            round,
            color: COLORS[Math.floor(Math.random() * COLORS.length)],
            rot: rand(0, Math.PI * 2),
            spin: rand(-0.22, 0.22),
            tilt: rand(0, Math.PI * 2),
            tiltSpeed: rand(0.05, 0.16),
            sway: rand(0.6, 1.6),
            swaySpeed: rand(0.03, 0.07),
            age: 0,
          });
        }
      });
    };

    const tick = (now) => {
      const dt = Math.min(2.5, (now - last) / 16.67); // frames at 60fps, capped after tab switches
      last = now;
      if (now - lastBurst > BURST_EVERY_MS) {
        burst();
        lastBurst = now;
      }
      ctx.clearRect(0, 0, W, H);
      for (let i = pieces.length - 1; i >= 0; i -= 1) {
        const p = pieces[i];
        p.age += dt;
        p.vy += GRAVITY * dt;
        p.vx *= Math.pow(0.985, dt);
        if (p.vy > 0) {
          // Falling: paper-like terminal speed and a side-to-side flutter.
          p.vy = Math.min(p.vy, 2.6 + p.h * 0.06);
          p.x += Math.sin(p.age * p.swaySpeed) * p.sway * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        p.tilt += p.tiltSpeed * dt;
        if (p.y > H + 40 || p.x < -40 || p.x > W + 40) {
          pieces.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.tilt));
        ctx.fillStyle = p.color;
        if (p.color === '#FFFFFF') {
          ctx.shadowColor = 'rgba(25, 25, 25, 0.18)';
          ctx.shadowBlur = 2;
        }
        ctx.beginPath();
        if (p.round) ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        else if (ctx.roundRect) ctx.roundRect(-p.w / 2, -p.h / 2, p.w, p.h, p.w / 2);
        else ctx.rect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.fill();
        ctx.restore();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="auth-confetti" aria-hidden="true" />;
};

export default ConfettiCanvas;
