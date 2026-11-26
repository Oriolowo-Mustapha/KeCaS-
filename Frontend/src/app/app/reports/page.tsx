"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { useStaffSession } from "@/components/app/useStaffSession";
import styles from "@/components/app/framed-sheet.module.css";
import type { ReportTable } from "@/lib/schemas";
import {
  deactivateUser,
  formatDateTime,
  formatNaira,
  getDriversReport,
  getFleetReport,
  getTripsReport,
  hasPermission,
  listAuditEvents,
  listUsers,
  reportCsvUrl,
  type AuditEventItem,
  type UserItem,
} from "@/lib/app-api";

export default function ReportsAuditPage() {
  const { user, loading, nav } = useStaffSession();
  const [tab, setTab] = useState<"reports" | "audit" | "users">("reports");
  const [tripsRpt, setTripsRpt] = useState<ReportTable | null>(null);
  const [fleetRpt, setFleetRpt] = useState<ReportTable | null>(null);
  const [driversRpt, setDriversRpt] = useState<ReportTable | null>(null);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [audit, setAudit] = useState<AuditEventItem[]>([]);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const canReports = hasPermission(user, "reports:view");
  const canUsers = hasPermission(user, "users:manage");

  const refresh = useCallback(async () => {
    if (!user) return;
    if (canReports) {
      setReportsLoading(true);
      const [trips, fleet, drivers] = await Promise.all([
        getTripsReport(),
        getFleetReport(),
        getDriversReport(),
      ]);
      if (trips.ok) setTripsRpt(trips.data);
      if (fleet.ok) setFleetRpt(fleet.data);
      if (drivers.ok) setDriversRpt(drivers.data);
      setReportsLoading(false);
    }
    if (canUsers) {
      const [auditResult, userResult] = await Promise.all([
        listAuditEvents(1, 30),
        listUsers(1, 30),
      ]);
      if (auditResult.ok) setAudit(auditResult.data.items);
      if (userResult.ok) setUsers(userResult.data.items);
    }
  }, [user, canReports, canUsers]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    if (canReports) {
      Promise.all([getTripsReport(), getFleetReport(), getDriversReport()]).then(
        ([trips, fleet, drivers]) => {
          if (!active) return;
          if (trips.ok) setTripsRpt(trips.data);
          if (fleet.ok) setFleetRpt(fleet.data);
          if (drivers.ok) setDriversRpt(drivers.data);
          setReportsLoading(false);
        },
      );
    }

    if (canUsers) {
      Promise.all([listAuditEvents(1, 30), listUsers(1, 30)]).then(
        ([auditResult, userResult]) => {
          if (!active) return;
          if (auditResult.ok) setAudit(auditResult.data.items);
          if (userResult.ok) setUsers(userResult.data.items);
        },
      );
    }

    return () => {
      active = false;
    };
  }, [user, canReports, canUsers]);

  async function onDeactivate(id: string) {
    setMsg(null);
    const res = await deactivateUser(id);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "User deactivated." });
    refresh();
  }

  return (
    <AppShell scopeLabel="Reports & audit" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Reports &amp; audit</h1>
          <p className={styles.pageSub}>
            Export CSV reports, inspect the append-only audit trail, and manage staff accounts.
          </p>
        </div>
        <button type="button" className={styles.btnSecondary} onClick={refresh}>
          Refresh
        </button>
      </div>

      {msg ? (
        <div className={`${styles.alert} ${msg.kind === "ok" ? styles.alertOk : styles.alertError}`}>
          {msg.text}
        </div>
      ) : null}

      <div className={styles.tabBar}>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === "reports" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("reports")}
        >
          Reports &amp; CSV
        </button>
        {canUsers ? (
          <>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === "audit" ? styles.tabBtnActive : ""}`}
              onClick={() => setTab("audit")}
            >
              Audit trail ({audit.length})
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === "users" ? styles.tabBtnActive : ""}`}
              onClick={() => setTab("users")}
            >
              Users ({users.length})
            </button>
          </>
        ) : null}
      </div>

      {loading ? (
        <div className={styles.empty}>Loading…</div>
      ) : tab === "reports" ? (
        !canReports ? (
          <div className={styles.empty}>Requires reports:view permission.</div>
        ) : (
          <div className={styles.splitGrid}>
            <div>
              <div className={styles.card}>
                <div className={styles.cardTitle}>
                  <span>CSV exports</span>
                </div>
                <div className={styles.btnRow}>
                  <a className={styles.btnSecondary} href={reportCsvUrl("trips")} target="_blank" rel="noreferrer">
                    Trips CSV
                  </a>
                  <a className={styles.btnSecondary} href={reportCsvUrl("fleet")} target="_blank" rel="noreferrer">
                    Fleet CSV
                  </a>
                  <a className={styles.btnSecondary} href={reportCsvUrl("drivers")} target="_blank" rel="noreferrer">
                    Drivers CSV
                  </a>
                  <a className={styles.btnSecondary} href={reportCsvUrl("availability-history")} target="_blank" rel="noreferrer">
                    Availability CSV
                  </a>
                  <a className={styles.btnSecondary} href={reportCsvUrl("fare-history")} target="_blank" rel="noreferrer">
                    Fare history CSV
                  </a>
                </div>
              </div>

              <ReportTablePanel title="Trips by day" report={tripsRpt} loading={reportsLoading} />
            </div>

            <aside>
              <ReportTablePanel title="Fleet by status" report={fleetRpt} loading={reportsLoading} />

              <ReportTablePanel title="Driver activity" report={driversRpt} loading={reportsLoading} />
            </aside>
          </div>
        )
      ) : tab === "audit" ? (
        <div className={styles.card}>
          {audit.length === 0 ? (
            <div className={styles.empty}>No audit events found.</div>
          ) : (
            <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Entity ID</th>
                    <th>Occurred</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((a) => (
                    <tr key={a.id}>
                      <td className={styles.mono}>{a.action}</td>
                      <td>{a.entityType}</td>
                      <td className={styles.mono}>{a.entityId ?? "—"}</td>
                      <td>{formatDateTime(a.occurredAtUtc)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className={styles.card}>
          {users.length === 0 ? (
            <div className={styles.empty}>No users found.</div>
          ) : (
            <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Roles</th>
                    <th>Status</th>
                    <th>Last login</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>{u.fullName}</td>
                      <td className={styles.mono}>{u.email}</td>
                      <td className={styles.mono}>{u.roles.join(", ")}</td>
                      <td>
                        <span className={styles.badge}>{u.status}</span>
                      </td>
                      <td>{formatDateTime(u.lastLoginAt)}</td>
                      <td>
                        {u.status === "ACTIVE" ? (
                          <button
                            type="button"
                            className={styles.btnDanger}
                            onClick={() => onDeactivate(u.id)}
                          >
                            Deactivate
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

function ReportTablePanel({
  title,
  report,
  loading,
}: {
  title: string;
  report: ReportTable | null;
  loading: boolean;
}) {
  const headingId = `report-${report?.report ?? title.toLowerCase().replaceAll(" ", "-")}`;

  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <div className={styles.cardTitle}>
        <h2 id={headingId}>{title}</h2>
        {report ? (
          <time className={styles.kpiCaption} dateTime={report.generatedAtUtc}>
            Generated {formatDateTime(report.generatedAtUtc)}
          </time>
        ) : null}
      </div>
      {!report ? (
        <p className={styles.empty} role={loading ? "status" : undefined}>
          {loading ? "Loading report…" : "Report data is unavailable. Use Refresh to try again."}
        </p>
      ) : report.rows.length === 0 ? (
        <p className={styles.empty}>No rows in this report for the current period.</p>
      ) : (
        <div className={styles.tableWrap} role="region" aria-label={`${title} report data`} tabIndex={0}>
          <table className={styles.table}>
            <thead>
              <tr>
                {report.columns.map((column) => (
                  <th key={column}>{reportColumnLabel(column)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row, rowIndex) => (
                <tr key={`${report.report}-${rowIndex}`}>
                  {row.map((value, columnIndex) => (
                    <td key={`${report.columns[columnIndex]}-${rowIndex}`}>
                      {reportCellText(value, report.columns[columnIndex] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function reportColumnLabel(column: string): string {
  if (column === "amount_kobo") return "Amount";
  if (column === "driver_id") return "Driver ID";

  return column
    .split("_")
    .map((part, index) => {
      if (part === "id") return "ID";
      if (part === "utc") return "UTC";
      return index === 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part;
    })
    .join(" ");
}

function reportCellText(value: unknown, column: string): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") {
    return column === "amount_kobo" ? formatNaira(value) : value.toLocaleString("en-NG");
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") {
    if (column.endsWith("_at_utc") || value.includes("T")) return formatDateTime(value);
    if (column === "status") {
      return value.replaceAll("_", " ").toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
    }
    return value;
  }
  return "—";
}
