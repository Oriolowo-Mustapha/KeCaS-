import type { ReportTable } from "@/lib/schemas";
import { extractBarSeries, extractFleetDistribution } from "@/lib/report-charts";
import styles from "./framed-sheet.module.css";

interface Props {
  trips: ReportTable | null;
  fleet: ReportTable | null;
  drivers: ReportTable | null;
}

const FLEET_COLORS = ["#16382b", "#d9822b", "#4e7a61", "#8d9b8e"] as const;

export function ReportCharts({ trips, fleet, drivers }: Props) {
  const tripSeries = extractBarSeries(trips, 8);
  const fleetShares = extractFleetDistribution(fleet);
  const driverSeries = extractBarSeries(drivers, 6);

  if (tripSeries.length === 0 && fleetShares.length === 0 && driverSeries.length === 0) {
    return null;
  }

  const maxTrips = Math.max(1, ...tripSeries.map((d) => d.value));
  const maxDriver = Math.max(1, ...driverSeries.map((d) => d.value));

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(18rem, 1fr))",
        gap: "1rem",
        marginBlockEnd: "1.25rem",
      }}
    >
      {tripSeries.length > 0 ? (
        <section className={styles.card} aria-label="Trips activity chart">
          <div className={styles.cardTitle}>
            <span>Trips activity</span>
          </div>
          <svg
            viewBox="0 0 320 150"
            width="100%"
            height="150"
            role="img"
            aria-label="Bar chart of trips by day"
          >
            {tripSeries.map((d, idx) => {
              const slotW = 300 / tripSeries.length;
              const barW = Math.max(14, slotW * 0.58);
              const x = 14 + idx * slotW + (slotW - barW) / 2;
              const barH = Math.max(4, Math.round((d.value / maxTrips) * 96));
              const y = 118 - barH;
              return (
                <g key={d.label}>
                  <rect x={x} y={y} width={barW} height={barH} rx={3} fill="#16382b" />
                  <text
                    x={x + barW / 2}
                    y={y - 4}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#16382b"
                  >
                    {d.value}
                  </text>
                  <text
                    x={x + barW / 2}
                    y={136}
                    textAnchor="middle"
                    fontSize="9"
                    fill="#4e5d52"
                  >
                    {d.label.slice(-5)}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>
      ) : null}

      {fleetShares.length > 0 ? (
        <section className={styles.card} aria-label="Fleet status breakdown">
          <div className={styles.cardTitle}>
            <span>Fleet status breakdown</span>
          </div>
          <div
            style={{
              display: "flex",
              height: "1.25rem",
              borderRadius: "999px",
              overflow: "hidden",
              background: "#e4e7df",
              marginBlock: "0.75rem",
            }}
          >
            {fleetShares.map((item, idx) => (
              <div
                key={item.label}
                style={{
                  width: `${Math.max(4, item.pct)}%`,
                  background: FLEET_COLORS[idx % FLEET_COLORS.length],
                }}
                title={`${item.label}: ${item.count} (${item.pct}%)`}
              />
            ))}
          </div>
          <div style={{ display: "grid", gap: "0.35rem", fontSize: "0.875rem" }}>
            {fleetShares.map((item, idx) => (
              <div
                key={item.label}
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
                  <span
                    style={{
                      inlineSize: "0.75rem",
                      blockSize: "0.75rem",
                      borderRadius: "2px",
                      background: FLEET_COLORS[idx % FLEET_COLORS.length],
                    }}
                  />
                  {item.label}
                </span>
                <span className={styles.mono}>
                  {item.count} ({item.pct}%)
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {driverSeries.length > 0 ? (
        <section className={styles.card} aria-label="Driver activity chart">
          <div className={styles.cardTitle}>
            <span>Driver activity</span>
          </div>
          <div style={{ display: "grid", gap: "0.5rem", marginTop: "0.5rem" }}>
            {driverSeries.map((d) => (
              <div key={d.label} style={{ display: "grid", gap: "0.2rem", fontSize: "0.8125rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span className={styles.mono}>{d.label.slice(0, 14)}</span>
                  <span className={styles.mono}>{d.value}</span>
                </div>
                <div style={{ height: "0.5rem", background: "#e4e7df", borderRadius: "999px" }}>
                  <div
                    style={{
                      width: `${Math.max(6, Math.round((d.value / maxDriver) * 100))}%`,
                      height: "100%",
                      borderRadius: "999px",
                      background: "#d9822b",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
