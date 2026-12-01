"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app/AppShell";
import { PaginationBar } from "@/components/app/PaginationBar";
import { ReportCharts } from "@/components/app/ReportCharts";
import { useStaffSession } from "@/components/app/useStaffSession";
import styles from "@/components/app/framed-sheet.module.css";
import type { ReportTable } from "@/lib/schemas";
import {
  activateUser,
  createUser,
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
  updateUser,
  type AuditEventItem,
  type UserItem,
} from "@/lib/app-api";

const ALL_ROLES = ["ADMIN", "MANAGER", "OPERATOR", "DRIVER", "PASSENGER"] as const;
const AUDIT_ENTITIES = ["", "user", "booking", "trip", "fare", "vehicle", "shift", "notice"] as const;

export default function ReportsAuditPage() {
  const { user, loading, nav } = useStaffSession({
    requiredAnyPermissions: ["reports:view", "users:manage"],
  });
  const [tab, setTab] = useState<"reports" | "audit" | "users">("reports");
  const [tripsRpt, setTripsRpt] = useState<ReportTable | null>(null);
  const [fleetRpt, setFleetRpt] = useState<ReportTable | null>(null);
  const [driversRpt, setDriversRpt] = useState<ReportTable | null>(null);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [audit, setAudit] = useState<AuditEventItem[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditEntityType, setAuditEntityType] = useState("");
  const [users, setUsers] = useState<UserItem[]>([]);
  const [userTotal, setUserTotal] = useState(0);
  const [userPage, setUserPage] = useState(1);
  const [userSearch, setUserSearch] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Create user form
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRoles, setNewRoles] = useState<string[]>(["OPERATOR"]);

  // Edit user inline state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRoles, setEditRoles] = useState<string[]>([]);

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
        listAuditEvents(auditPage, 25, auditEntityType || undefined),
        listUsers(userPage, 20),
      ]);
      if (auditResult.ok) {
        setAudit(auditResult.data.items);
        setAuditTotal(auditResult.data.total);
      }
      if (userResult.ok) {
        setUsers(userResult.data.items);
        setUserTotal(userResult.data.total);
      }
    }
  }, [user, canReports, canUsers, auditPage, auditEntityType, userPage]);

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
      Promise.all([
        listAuditEvents(auditPage, 25, auditEntityType || undefined),
        listUsers(userPage, 20),
      ]).then(([auditResult, userResult]) => {
        if (!active) return;
        if (auditResult.ok) {
          setAudit(auditResult.data.items);
          setAuditTotal(auditResult.data.total);
        }
        if (userResult.ok) {
          setUsers(userResult.data.items);
          setUserTotal(userResult.data.total);
        }
      });
    }

    return () => {
      active = false;
    };
  }, [user, canReports, canUsers, auditPage, auditEntityType, userPage]);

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

  async function onActivate(id: string) {
    setMsg(null);
    const res = await activateUser(id);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "User activated." });
    refresh();
  }

  function toggleRole(list: string[], role: string): string[] {
    return list.includes(role) ? list.filter((r) => r !== role) : [...list, role];
  }

  async function onCreateUser(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await createUser({
      fullName: newFullName.trim(),
      email: newEmail.trim(),
      phone: newPhone.trim() || null,
      password: newPassword,
      roles: newRoles,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Created user ${newEmail.trim()}.` });
    setNewFullName("");
    setNewEmail("");
    setNewPhone("");
    setNewPassword("");
    setShowCreateUser(false);
    refresh();
  }

  function startEditUser(u: UserItem) {
    setEditingUserId(u.id);
    setEditFullName(u.fullName);
    setEditPhone(u.phone ?? "");
    setEditRoles(u.roles);
  }

  async function onSaveUser(e: FormEvent) {
    e.preventDefault();
    if (!editingUserId) return;
    setMsg(null);
    const res = await updateUser(editingUserId, {
      fullName: editFullName.trim(),
      phone: editPhone.trim(),
      roles: editRoles,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "User updated." });
    setEditingUserId(null);
    refresh();
  }

  const filteredUsers = userSearch.trim()
    ? users.filter((u) => {
        const q = userSearch.trim().toLowerCase();
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.roles.some((r) => r.toLowerCase().includes(q))
        );
      })
    : users;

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
          <>
            <ReportCharts trips={tripsRpt} fleet={fleetRpt} drivers={driversRpt} />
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
          </>
        )
      ) : tab === "audit" ? (
        <div className={styles.card}>
          <div className={styles.toolbar}>
            <span className={styles.toolbarGrow} style={{ fontWeight: 500 }}>
              Audit trail ({auditTotal})
            </span>
            <select
              className={styles.select}
              value={auditEntityType}
              onChange={(e) => {
                setAuditEntityType(e.target.value);
                setAuditPage(1);
              }}
              aria-label="Filter audit events by entity type"
            >
              {AUDIT_ENTITIES.map((et) => (
                <option key={et || "all"} value={et}>
                  {et ? `Entity: ${et}` : "All entities"}
                </option>
              ))}
            </select>
          </div>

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

          <PaginationBar
            page={auditPage}
            pageSize={25}
            total={auditTotal}
            onPageChange={setAuditPage}
          />
        </div>
      ) : (
        <>
          <div className={styles.card}>
            <div className={styles.toolbar}>
              <input
                className={`${styles.input} ${styles.toolbarGrow}`}
                placeholder="Search users by name, email, or role…"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                aria-label="Search users"
              />
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => setShowCreateUser((v) => !v)}
              >
                {showCreateUser ? "Close form" : "Create user"}
              </button>
            </div>

            {showCreateUser ? (
              <form onSubmit={onCreateUser} style={{ marginBlockEnd: "1.25rem", paddingBlockEnd: "1.25rem", borderBottom: "1px solid var(--border)" }}>
                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label}>Full name</label>
                    <input
                      className={styles.input}
                      value={newFullName}
                      onChange={(e) => setNewFullName(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Email</label>
                    <input
                      type="email"
                      className={styles.input}
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Phone (optional)</label>
                    <input
                      className={styles.input}
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Initial password</label>
                    <input
                      type="password"
                      className={styles.input}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      minLength={10}
                      required
                    />
                  </div>
                  <div className={`${styles.field} ${styles.fieldFull}`}>
                    <span className={styles.label}>Roles</span>
                    <div className={styles.btnRow}>
                      {ALL_ROLES.map((role) => (
                        <label key={role} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.875rem" }}>
                          <input
                            type="checkbox"
                            checked={newRoles.includes(role)}
                            onChange={() => setNewRoles((prev) => toggleRole(prev, role))}
                          />
                          {role}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
                <div className={styles.formActions}>
                  <button type="submit" className={styles.btnPrimary}>
                    Save new user
                  </button>
                </div>
              </form>
            ) : null}

            {editingUserId ? (
              <form onSubmit={onSaveUser} style={{ marginBlockEnd: "1.25rem", padding: "1rem", border: "1px solid var(--border)", borderRadius: "var(--radius-control)" }}>
                <div className={styles.cardTitle}>
                  <span>Edit user</span>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => setEditingUserId(null)}
                  >
                    Cancel
                  </button>
                </div>
                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label}>Full name</label>
                    <input
                      className={styles.input}
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Phone</label>
                    <input
                      className={styles.input}
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                    />
                  </div>
                  <div className={`${styles.field} ${styles.fieldFull}`}>
                    <span className={styles.label}>Roles</span>
                    <div className={styles.btnRow}>
                      {ALL_ROLES.map((role) => (
                        <label key={role} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.875rem" }}>
                          <input
                            type="checkbox"
                            checked={editRoles.includes(role)}
                            onChange={() => setEditRoles((prev) => toggleRole(prev, role))}
                          />
                          {role}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
                <div className={styles.formActions}>
                  <button type="submit" className={styles.btnPrimary}>
                    Update user
                  </button>
                </div>
              </form>
            ) : null}

            {filteredUsers.length === 0 ? (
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
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td>{u.fullName}</td>
                        <td className={styles.mono}>{u.email}</td>
                        <td className={styles.mono}>{u.roles.join(", ")}</td>
                        <td>
                          <span className={styles.badge}>{u.status}</span>
                        </td>
                        <td>{formatDateTime(u.lastLoginAt)}</td>
                        <td>
                          <div className={styles.btnRow}>
                            <button
                              type="button"
                              className={styles.btnSecondary}
                              onClick={() => startEditUser(u)}
                            >
                              Edit
                            </button>
                            {u.status === "ACTIVE" ? (
                              <button
                                type="button"
                                className={styles.btnDanger}
                                onClick={() => onDeactivate(u.id)}
                              >
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                onClick={() => onActivate(u.id)}
                              >
                                Activate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <PaginationBar
              page={userPage}
              pageSize={20}
              total={userTotal}
              onPageChange={setUserPage}
            />
          </div>
        </>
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
