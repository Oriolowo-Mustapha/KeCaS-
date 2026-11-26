"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app/AppShell";
import { RouteSequence } from "@/components/RouteSequence";
import { useStaffSession } from "@/components/app/useStaffSession";
import styles from "@/components/app/framed-sheet.module.css";
import { staffCapabilities } from "@/lib/staff-access";
import {
  approveFare,
  changeVehicleStatus,
  formatNaira,
  hasPermission,
  listDrivers,
  listFaresAdmin,
  listRoutesAdmin,
  listVehicles,
  proposeFare,
  rejectFare,
  submitFare,
  type DriverItem,
  type FareAdminItem,
  type RouteAdminItem,
  type VehicleItem,
} from "@/lib/app-api";

export default function FleetFaresPage() {
  const { user, loading, nav } = useStaffSession();
  const [tab, setTab] = useState<"vehicles" | "drivers" | "fares">("vehicles");
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [drivers, setDrivers] = useState<DriverItem[]>([]);
  const [routes, setRoutes] = useState<RouteAdminItem[]>([]);
  const [fares, setFares] = useState<FareAdminItem[]>([]);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const access = staffCapabilities(user?.permissions ?? []);
  const canViewVehicles = access.canViewVehicles;
  const canViewDrivers = access.canViewDrivers;
  const canProposeFares = access.canProposeFares;
  const canManageNetwork = access.canManageNetwork;

  // Propose route fare
  const [fareRouteId, setFareRouteId] = useState("");
  const [fareNaira, setFareNaira] = useState("150");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const selectedRoute = routes.find((route) => route.id === fareRouteId);

  async function refresh() {
    if (!user) return;
    if (canViewVehicles) {
      const v = await listVehicles(1, 50);
      if (v.ok) setVehicles(v.data.items);
    }
    if (canViewDrivers) {
      const d = await listDrivers(1, 50);
      if (d.ok) setDrivers(d.data.items);
    }
    if (canProposeFares) {
      const f = await listFaresAdmin(1, 50);
      if (f.ok) setFares(f.data.items);
    }
    if (canManageNetwork) {
      const r = await listRoutesAdmin(1, 50);
      if (r.ok) {
        setRoutes(r.data.items);
        if (r.data.items[0]) setFareRouteId((x) => x || r.data.items[0].id);
      }
    }
  }

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) setEffectiveFrom((prev) => prev || new Date().toISOString().slice(0, 10));
    });
    if (canViewVehicles) {
      listVehicles(1, 50).then((v) => {
        if (active && v.ok) setVehicles(v.data.items);
      });
    }
    if (canViewDrivers) {
      listDrivers(1, 50).then((d) => {
        if (active && d.ok) setDrivers(d.data.items);
      });
    }
    if (canProposeFares) {
      listFaresAdmin(1, 50).then((f) => {
        if (active && f.ok) setFares(f.data.items);
      });
    }
    if (canManageNetwork) {
      listRoutesAdmin(1, 50).then((r) => {
        if (active && r.ok) {
          setRoutes(r.data.items);
          if (r.data.items[0]) setFareRouteId((x) => x || r.data.items[0].id);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [user, canViewVehicles, canViewDrivers, canProposeFares, canManageNetwork]);

  async function onVehicleStatus(id: string, status: string) {
    setMsg(null);
    const res = await changeVehicleStatus(id, status, "Updated from fleet console");
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Vehicle status set to ${status}.` });
    refresh();
  }

  async function onProposeFare(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await proposeFare({
      scope: "ROUTE",
      routeId: fareRouteId,
      amountKobo: Math.round(Number(fareNaira) * 100),
      effectiveFrom,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "Fare draft created." });
    refresh();
  }

  async function onFareAction(action: "submit" | "approve" | "reject", id: string) {
    setMsg(null);
    const res =
      action === "submit"
        ? await submitFare(id)
        : action === "approve"
          ? await approveFare(id)
          : await rejectFare(id);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Fare ${action}ed.` });
    refresh();
  }

  return (
    <AppShell scopeLabel="Fleet & fares" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Fleet &amp; fares</h1>
          <p className={styles.pageSub}>
            Registered vehicles, masked driver licences, and published union fares.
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
          className={`${styles.tabBtn} ${tab === "vehicles" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("vehicles")}
        >
          Vehicles ({vehicles.length})
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === "drivers" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("drivers")}
        >
          Drivers ({drivers.length})
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === "fares" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("fares")}
        >
          Fares ({fares.length})
        </button>
      </div>

      {loading ? (
        <div className={styles.empty}>Loading…</div>
      ) : tab === "vehicles" ? (
        <div className={styles.card}>
          {vehicles.length === 0 ? (
            <div className={styles.empty}>No vehicles in view.</div>
          ) : (
            <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Plate</th>
                    <th>Category</th>
                    <th className={styles.num}>Seats</th>
                    <th>Status</th>
                    {hasPermission(user, "vehicles:manage") ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {vehicles.map((v) => (
                    <tr key={v.id}>
                      <td className={styles.mono}>{v.code}</td>
                      <td className={styles.mono}>{v.plateNumber}</td>
                      <td>{v.category}</td>
                      <td className={styles.num}>{v.capacity}</td>
                      <td>
                        <span className={styles.badge}>{v.status}</span>
                      </td>
                      {hasPermission(user, "vehicles:manage") ? (
                        <td>
                          <div className={styles.btnRow}>
                            {v.status !== "ACTIVE" ? (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                onClick={() => onVehicleStatus(v.id, "ACTIVE")}
                              >
                                Set active
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={styles.btnDanger}
                                onClick={() => onVehicleStatus(v.id, "MAINTENANCE")}
                              >
                                Maintenance
                              </button>
                            )}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === "drivers" ? (
        <div className={styles.card}>
          {drivers.length === 0 ? (
            <div className={styles.empty}>No drivers in view.</div>
          ) : (
            <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Driver ID</th>
                    <th>Licence (masked)</th>
                    <th>Expiry</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {drivers.map((d) => (
                    <tr key={d.id}>
                      <td className={styles.mono}>{d.id.slice(0, 8)}</td>
                      <td className={styles.mono}>{d.licenceMasked}</td>
                      <td className={styles.mono}>{d.licenceExpiry}</td>
                      <td>
                        <span className={styles.badge}>{d.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          {canProposeFares && canManageNetwork && routes.length > 0 ? (
            <div className={styles.card}>
              <div className={styles.cardTitle}>Propose route fare</div>
              <form onSubmit={onProposeFare}>
                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label}>Route</label>
                    <select
                      className={styles.select}
                      value={fareRouteId}
                      onChange={(e) => setFareRouteId(e.target.value)}
                    >
                      {routes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.code} · {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Amount (₦)</label>
                    <input
                      type="number"
                      min={10}
                      className={styles.input}
                      value={fareNaira}
                      onChange={(e) => setFareNaira(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Effective from</label>
                    <input
                      type="date"
                      className={styles.input}
                      value={effectiveFrom}
                      onChange={(e) => setEffectiveFrom(e.target.value)}
                      required
                    />
                  </div>
                </div>
                {selectedRoute ? (
                  <div className={styles.bookingRoute}>
                    <div className={styles.cardTitle}>Route sequence</div>
                    <RouteSequence route={selectedRoute} orientation="horizontal" compact />
                  </div>
                ) : null}
                <div className={styles.formActions}>
                  <button type="submit" className={styles.btnPrimary}>
                    Create draft fare
                  </button>
                </div>
              </form>
            </div>
          ) : null}

          <div className={styles.card}>
            <div className={styles.cardTitle}>Fare schedule</div>
            {fares.length === 0 ? (
              <div className={styles.empty}>No fares found.</div>
            ) : (
              <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Scope</th>
                      <th>Target</th>
                      <th className={styles.num}>Amount</th>
                      <th>Effective</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fares.map((f) => (
                      <tr key={f.id}>
                        <td>{f.scope}</td>
                        <td className={styles.mono}>
                          {f.routeCode ??
                            (f.fromZoneCode && f.toZoneCode
                              ? `${f.fromZoneCode}→${f.toZoneCode}`
                              : f.category ?? "—")}
                        </td>
                        <td className={styles.num}>{formatNaira(f.amountKobo)}</td>
                        <td className={styles.mono}>{f.effectiveFrom}</td>
                        <td>
                          <span className={styles.badge}>{f.status}</span>
                        </td>
                        <td>
                          <div className={styles.btnRow}>
                            {f.status === "DRAFT" ? (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                onClick={() => onFareAction("submit", f.id)}
                              >
                                Submit
                              </button>
                            ) : null}
                            {f.status === "PENDING_APPROVAL" &&
                            hasPermission(user, "fares:approve") ? (
                              <>
                                <button
                                  type="button"
                                  className={styles.btnSecondary}
                                  onClick={() => onFareAction("approve", f.id)}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className={styles.btnDanger}
                                  onClick={() => onFareAction("reject", f.id)}
                                >
                                  Reject
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}
