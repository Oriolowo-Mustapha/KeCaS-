"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./split-flap.module.css";

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789-";

export interface SplitFlapTextProps {
  text: string;
  columns?: number;
  size?: "sm" | "md";
  tone?: "forest" | "sand";
  ariaLabel?: string;
}

function FlapTile({
  targetChar,
  index,
  size,
  tone,
}: {
  targetChar: string;
  index: number;
  size: "sm" | "md";
  tone: "forest" | "sand";
}) {
  const normalized = targetChar.toUpperCase();
  const [shown, setShown] = useState(normalized);
  const [flipping, setFlipping] = useState(false);
  const shownRef = useRef(normalized);

  useEffect(() => {
    if (shownRef.current === normalized) return;

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced || normalized === " ") {
      const immediate = window.setTimeout(() => {
        shownRef.current = normalized;
        setShown(normalized);
        setFlipping(false);
      }, 0);
      return () => window.clearTimeout(immediate);
    }

    let step = 0;
    const steps = 3;
    let intervalId: number | null = null;
    const startDelay = Math.min(index * 22, 160);

    const timerId = window.setTimeout(() => {
      setFlipping(true);
      intervalId = window.setInterval(() => {
        step += 1;
        if (step >= steps) {
          if (intervalId !== null) window.clearInterval(intervalId);
          shownRef.current = normalized;
          setShown(normalized);
          setFlipping(false);
          return;
        }
        const seed = (normalized.charCodeAt(0) + step * 7 + index * 3) % GLYPHS.length;
        const nextGlyph = GLYPHS[seed] ?? normalized;
        shownRef.current = nextGlyph;
        setShown(nextGlyph);
      }, 42);
    }, startDelay);

    return () => {
      window.clearTimeout(timerId);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [normalized, index]);

  return (
    <span
      className={`${styles.cell} ${size === "md" ? styles.cellMd : styles.cellSm} ${
        tone === "sand" ? styles.toneSand : styles.toneForest
      } ${flipping ? styles.cellFlipping : ""}`}
      aria-hidden="true"
    >
      <span className={styles.char}>{shown === " " ? "\u00A0" : shown}</span>
      <span className={styles.seam} />
    </span>
  );
}

export function SplitFlapText({
  text,
  columns,
  size = "sm",
  tone = "forest",
  ariaLabel,
}: SplitFlapTextProps) {
  const upper = text.toUpperCase();
  const count = columns ?? upper.length;
  const padded = upper.padEnd(count, " ").slice(0, count);

  return (
    <span
      className={`${styles.board} ${tone === "sand" ? styles.boardSand : styles.boardForest}`}
      aria-label={ariaLabel ?? text}
    >
      <span className={styles.indicator} aria-hidden="true" />
      <span className={styles.cells}>
        {Array.from(padded).map((ch, idx) => (
          <FlapTile
            key={idx}
            targetChar={ch}
            index={idx}
            size={size}
            tone={tone}
          />
        ))}
      </span>
      <span className="visually-hidden">{text}</span>
    </span>
  );
}
