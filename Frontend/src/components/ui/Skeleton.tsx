import { cn } from "@/lib/utils";
import styles from "./skeleton.module.css";

interface SkeletonProps {
  width?: string;
  height?: string;
  radius?: string;
  className?: string;
}

export function Skeleton({
  width = "100%",
  height = "1rem",
  radius,
  className,
}: SkeletonProps) {
  return (
    <span
      className={cn(styles.skeleton, className)}
      style={{ width, height, borderRadius: radius }}
      aria-hidden="true"
    />
  );
}

export function CardListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className={styles.cardGrid} role="status" aria-label="Loading content">
      {Array.from({ length: count }, (_, idx) => (
        <div className={styles.cardItem} key={idx}>
          <Skeleton width="42%" height="1.05rem" />
          <Skeleton width="78%" height="0.85rem" />
          <Skeleton width="55%" height="0.85rem" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({
  rows = 4,
  cols = 4,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div className={styles.tableGrid} role="status" aria-label="Loading table">
      {Array.from({ length: rows }, (_, rowIdx) => (
        <div
          key={rowIdx}
          className={styles.tableRow}
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }, (_, colIdx) => (
            <Skeleton
              key={colIdx}
              width={colIdx === 0 ? "75%" : "88%"}
              height="0.9rem"
            />
          ))}
        </div>
      ))}
    </div>
  );
}
