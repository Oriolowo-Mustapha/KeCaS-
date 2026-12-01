import { encodeQrMatrix } from "@/lib/qr-svg";

interface Props {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodeSvg({ value, size = 160, label }: Props) {
  const matrix = encodeQrMatrix(value);
  const quiet = 4;
  const total = matrix.length + quiet * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label ?? `QR code for ${value}`}
    >
      <rect width={total} height={total} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width={1}
              height={1}
              fill="#111814"
            />
          ) : null,
        ),
      )}
    </svg>
  );
}
