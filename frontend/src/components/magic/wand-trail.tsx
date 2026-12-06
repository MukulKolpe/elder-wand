"use client";

import { useEffect, useRef } from "react";

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number };

type Rgb = readonly [number, number, number];
const GOLD_LEAF: Rgb = [255, 230, 168];
const CANDLE: Rgb = [242, 196, 109];
const EMBER: Rgb = [255, 122, 69];
const MAX_SPARKS = 320;
const GRAVITY = 240;

/** Gold leaf, then candle gold, then ember, as `burnt` goes from 0 to 1. */
function burnColour(burnt: number): string {
  const t = Math.min(1, Math.max(0, burnt));
  const [a, b, f]: [Rgb, Rgb, number] =
    t < 0.5 ? [GOLD_LEAF, CANDLE, t * 2] : [CANDLE, EMBER, t * 2 - 1];
  const mix = (k: 0 | 1 | 2) => Math.round(a[k] + (b[k] - a[k]) * f);
  return `${mix(0)}, ${mix(1)}, ${mix(2)}`;
}

/**
 * Sparks the wand sheds as it moves, and a burst where it clicks. The wand itself is a real cursor
 * (see `globals.css`), so this only decorates and never decides where a click lands. It draws only
 * while a spark is alight, only for a mouse or pen, and never with reduced motion.
 */
export function WandTrail() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const sparks: Spark[] = [];
    const tip = { x: 0, y: 0, shown: false };
    let frame = 0;
    let last = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const shed = (x: number, y: number, count: number, burst: boolean) => {
      for (let i = 0; i < count && sparks.length < MAX_SPARKS; i++) {
        const angle = burst ? (i / count) * Math.PI * 2 : Math.random() * Math.PI * 2;
        const speed = burst ? 90 + Math.random() * 160 : 12 + Math.random() * 46;
        const max = burst ? 0.6 + Math.random() * 0.6 : 0.45 + Math.random() * 0.7;
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (burst ? 40 : 18),
          life: max,
          max,
          r: 0.6 + Math.random() * (burst ? 1.8 : 1.3),
        });
      }
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      ctx.globalCompositeOperation = "lighter";
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        if (!s) continue;
        s.life -= dt;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        s.vy += GRAVITY * dt;
        s.vx *= 0.985;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const left = s.life / s.max;
        const colour = burnColour(1 - left);
        ctx.fillStyle = `rgba(${colour}, ${0.22 * left})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(${colour}, ${left})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      // Sleep once the last spark is out; the next movement wakes it.
      frame = sparks.length > 0 ? requestAnimationFrame(draw) : 0;
    };

    const wake = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const dx = event.clientX - tip.x;
      const dy = event.clientY - tip.y;
      const travelled = tip.shown ? Math.hypot(dx, dy) : 0;
      // Lay sparks along the path, so a fast stroke leaves a trail rather than clumps.
      const steps = Math.min(6, Math.floor(travelled / 7));
      for (let s = 1; s <= steps; s++) {
        shed(tip.x + (dx * s) / steps, tip.y + (dy * s) / steps, 1, false);
      }
      tip.x = event.clientX;
      tip.y = event.clientY;
      tip.shown = true;
      if (steps > 0) wake();
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      shed(event.clientX, event.clientY, 26, true);
      wake();
    };
    const onLeave = () => {
      tip.shown = false;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-[100]" />
  );
}
