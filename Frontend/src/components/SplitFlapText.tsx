import type { CSSProperties } from "react";
import styles from "./split-flap.module.css";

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
  return (
    <span
      className={`${styles.cell} ${size === "md" ? styles.cellMd : styles.cellSm} ${
        tone === "sand" ? styles.toneSand : styles.toneForest
      }`}
      aria-hidden="true"
    >
      {targetChar !== " " ? (
        <span
          key={targetChar}
          className={styles.char}
          style={{ "--flap-delay": `${Math.min(index * 16, 96)}ms` } as CSSProperties}
        >
          {targetChar}
        </span>
      ) : null}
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
