"use client";

import { type CSSProperties, useEffect, useRef } from "react";
import styles from "./inscribed-title.module.css";

type Props = { text: string; className?: string };

const VIEW_WIDTH = 1000;
const BASELINE = 190;
/** When the first letter starts, and how long after it each next one does, in seconds. */
const FIRST = 0.3;
const BEAT = 0.13;

/**
 * A heading written as if by a wand: a point of light moves along the word, each letter's outline
 * is traced behind it and then filled with gold, and a glint crosses the word from time to time.
 * Screen readers get the plain text; the drawing is hidden from them.
 */
export function InscribedTitle({ text, className }: Props) {
  const word = useRef<SVGTextElement>(null);
  const tip = useRef<SVGGElement>(null);
  const glyphs = Array.from(text, (glyph, at) => ({ glyph, at }));

  // The tip follows the letters as the CSS traces them, measured once the script face has loaded.
  useEffect(() => {
    const text = word.current;
    const spark = tip.current;
    if (!text || !spark || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let animation: Animation | undefined;
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (cancelled) return;
      const count = text.getNumberOfChars();
      const total = FIRST + BEAT * count + 0.9;
      const move = (x: number, y: number, offset: number, opacity = 1): Keyframe => ({
        transform: `translate(${x}px, ${y}px)`,
        opacity,
        offset,
      });
      const first = text.getStartPositionOfChar(0);
      const frames = [move(first.x - 40, BASELINE - 20, 0, 0)];
      let end = first.x;
      for (let i = 0; i < count; i++) {
        const start = text.getStartPositionOfChar(i);
        end = text.getEndPositionOfChar(i).x;
        const from = (FIRST + BEAT * i) / total;
        const to = (FIRST + BEAT * (i + 1)) / total;
        frames.push(move(start.x, BASELINE - 40, from));
        frames.push(move((start.x + end) / 2, BASELINE - 150, (from + to) / 2));
      }
      frames.push(move(end, BASELINE - 50, (FIRST + BEAT * count) / total));
      frames.push(move(end + 60, BASELINE - 140, 1, 0));
      animation = spark.animate(frames, { duration: total * 1000, fill: "forwards" });
    });
    return () => {
      cancelled = true;
      animation?.cancel();
    };
  }, []);

  return (
    <h1 className={className}>
      <span className="sr-only">{text}</span>
      <svg
        aria-hidden
        viewBox={`0 0 ${VIEW_WIDTH} 260`}
        className={styles.svg}
        style={{ "--letters": glyphs.length } as CSSProperties}
      >
        <defs>
          <linearGradient id="inscribed-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe6a8" />
            <stop offset="0.55" stopColor="#f2c46d" />
            <stop offset="1" stopColor="#c48c36" />
          </linearGradient>
          <linearGradient id="inscribed-sheen" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff8e6" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff8e6" stopOpacity="0.85" />
            <stop offset="1" stopColor="#fff8e6" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="inscribed-tip">
            <stop offset="0" stopColor="#fff8e6" stopOpacity="0.95" />
            <stop offset="0.25" stopColor="#ffe6a8" stopOpacity="0.6" />
            <stop offset="1" stopColor="#f2c46d" stopOpacity="0" />
          </radialGradient>
          <filter id="inscribed-glow" x="-10%" y="-40%" width="120%" height="180%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <clipPath id="inscribed-clip">
            <text x={VIEW_WIDTH / 2} y={BASELINE} textAnchor="middle" className={styles.text}>
              {text}
            </text>
          </clipPath>
        </defs>
        <g filter="url(#inscribed-glow)">
          <text
            ref={word}
            x={VIEW_WIDTH / 2}
            y={BASELINE}
            textAnchor="middle"
            className={styles.text}
          >
            {glyphs.map(({ glyph, at }) => (
              <tspan key={at} className={styles.letter} style={{ "--at": at } as CSSProperties}>
                {glyph}
              </tspan>
            ))}
          </text>
        </g>
        <g clipPath="url(#inscribed-clip)">
          <rect
            className={styles.glint}
            y="0"
            width="260"
            height="260"
            fill="url(#inscribed-sheen)"
          />
        </g>
        <g ref={tip} opacity="0">
          <circle r="46" fill="url(#inscribed-tip)" />
          <circle r="5" fill="#fffdf5" />
          <path d="M0 -22 L2 -2 L22 0 L2 2 L0 22 L-2 2 L-22 0 L-2 -2 Z" fill="#fff8e6" />
        </g>
      </svg>
    </h1>
  );
}
