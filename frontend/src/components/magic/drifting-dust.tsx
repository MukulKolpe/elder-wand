"use client";

import { useEffect, useRef } from "react";

type Mote = {
  x: number;
  y: number;
  r: number;
  rise: number;
  sway: number;
  phase: number;
  twinkle: number;
  depth: number;
};

/** About this many motes on a 1440 by 900 screen, fewer on smaller ones. */
const DENSITY = 130;
/** How near the pointer a mote must be to join a constellation, and how far apart two may be. */
const REACH = 260;
const LINK = 170;

function scatter(width: number, height: number): Mote[] {
  const count = Math.round(DENSITY * Math.min(1, (width * height) / (1440 * 900)));
  return Array.from({ length: count }, () => {
    const depth = 0.3 + Math.random() * 0.7;
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.4 + depth * 1.4,
      rise: 3 + depth * 11,
      sway: 4 + Math.random() * 10,
      phase: Math.random() * Math.PI * 2,
      twinkle: 0.4 + Math.random() * 1.4,
      depth,
    };
  });
}

/**
 * Gold dust drifting upward behind the page, each mote at its own depth so the pointer moves the
 * near ones more, and the motes around the pointer drawn together into a constellation. With
 * reduced motion the dust is drawn once and stays still.
 */
export function DriftingDust() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let motes: Mote[] = [];
    const lean = { x: 0, y: 0, tx: 0, ty: 0 };
    const pointer = { x: -1e4, y: -1e4 };
    let frame = 0;
    let last = performance.now();
    const near: { x: number; y: number; w: number }[] = [];

    /** Motes close to the pointer join into a constellation, fading with distance from it. */
    const constellate = () => {
      ctx.lineWidth = 0.7;
      for (let i = 0; i < near.length; i++) {
        const a = near[i] as (typeof near)[number];
        for (let j = i + 1; j < near.length; j++) {
          const b = near[j] as (typeof near)[number];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d > LINK) continue;
          ctx.strokeStyle = `rgba(255, 230, 168, ${0.32 * (1 - d / LINK) * Math.min(a.w, b.w)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    };

    const paint = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      near.length = 0;
      for (const m of motes) {
        const x = m.x + Math.sin(t * 0.25 + m.phase) * m.sway + lean.x * m.depth * 18;
        const y = m.y + lean.y * m.depth * 12;
        const reach = Math.hypot(x - pointer.x, y - pointer.y);
        if (reach < REACH) near.push({ x, y, w: 1 - reach / REACH });
        const alpha = (0.18 + 0.5 * m.depth) * (0.55 + 0.45 * Math.sin(t * m.twinkle + m.phase));
        ctx.fillStyle = `rgba(242, 196, 109, ${alpha * 0.25})`;
        ctx.beginPath();
        ctx.arc(x, y, m.r * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 230, 168, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      constellate();
      ctx.globalCompositeOperation = "source-over";
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      motes = scatter(width, height);
      if (still) paint(0);
    };

    const onMove = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      lean.tx = event.clientX / width - 0.5;
      lean.ty = event.clientY / height - 0.5;
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (document.hidden) return;
      lean.x += (lean.tx - lean.x) * dt * 2;
      lean.y += (lean.ty - lean.y) * dt * 2;
      for (const m of motes) {
        m.y -= m.rise * dt;
        if (m.y < -10) {
          m.y = height + 10;
          m.x = Math.random() * width;
        }
      }
      paint(now / 1000);
    };

    resize();
    window.addEventListener("resize", resize);
    if (!still) {
      window.addEventListener("pointermove", onMove, { passive: true });
      frame = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-0" />;
}
