import type { ReportTable } from "./schemas";

export interface ChartDatum {
  label: string;
  value: number;
}

export interface FleetShareDatum {
  label: string;
  count: number;
  pct: number;
}

export function extractBarSeries(
  report: ReportTable | null,
  maxBars = 10,
): ChartDatum[] {
  if (!report || report.rows.length === 0 || report.columns.length < 2) {
    return [];
  }

  const labelIdx = report.columns.findIndex((col) => {
    const first = report.rows[0]?.[report.columns.indexOf(col)];
    return typeof first === "string";
  });
  const valueIdx = report.columns.findIndex((col, idx) => {
    if (idx === labelIdx) return false;
    const first = report.rows[0]?.[idx];
    return typeof first === "number";
  });

  if (labelIdx < 0 || valueIdx < 0) {
    return [];
  }

  return report.rows
    .slice(0, maxBars)
    .map((row) => ({
      label: String(row[labelIdx] ?? "—"),
      value: Number(row[valueIdx] ?? 0),
    }))
    .filter((d) => Number.isFinite(d.value));
}

export function extractFleetDistribution(
  report: ReportTable | null,
): FleetShareDatum[] {
  const series = extractBarSeries(report, 12);
  if (series.length === 0) return [];

  const total = series.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  if (total <= 0) return [];

  return series.map((item) => ({
    label: item.label.replaceAll("_", " "),
    count: item.value,
    pct: Math.round((item.value / total) * 100),
  }));
}
