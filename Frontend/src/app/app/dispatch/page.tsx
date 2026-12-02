"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app/AppShell";
import { LiveBadge } from "@/components/app/LiveBadge";
import { PaginationBar } from "@/components/app/PaginationBar";
import { RouteSequence } from "@/components/RouteSequence";
import { TabPanel } from "@/components/ui/MotionPrimitives";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useStaffSession } from "@/components/app/useStaffSession";
import { useTransitStream } from "@/components/app/useTransitStream";
import styles from "@/components/app/framed-sheet.module.css";
import { staffCapabilities } from "@/lib/staff-access";
import {
  cancelTrip,
  checkInShift,
  checkOutShift,
  completeTrip,
  createTrip,
  formatDateTime,
  formatNaira,
  getCheckInOptions,
  getPublicRoutes,
  listDrivers,
  listMyTrips,
  listRoutesAdmin,
  listShifts,
  listStops,
  listTrips,
  listVehicles,
  startTrip,
  updateTrip,
  type DriverItem,
  type RouteAdminItem,
  type ShiftItem,
  type StopItem,
  type TripItem,
  type VehicleItem,
} from "@/lib/app-api";
import type { Route } from "@/lib/schemas";

export default function DispatchPage() {
  const { user, loading, nav } = useStaffSession({
    requiredAnyPermissions: ["trips:manage", "drivers:checkin"],
    allowRoles: ["DRIVER"],
  });
  const [tab, setTab] = useState<"trips" | "shifts">("trips");
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [tripTotal, setTripTotal] = useState(0);
  const [tripPage, setTripPage] = useState(1);
  const [tripStatusFilter, setTripStatusFilter] = useState("");
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [shiftTotal, setShiftTotal] = useState(0);
  const [shiftPage, setShiftPage] = useState(1);
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [drivers, setDrivers] = useState<DriverItem[]>([]);
  const [routes, setRoutes] = useState<RouteAdminItem[]>([]);
  const [publishedRoutes, setPublishedRoutes] = useState<Route[] | null>(null);
  const [stops, setStops] = useState<StopItem[]>([]);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Schedule trip form
  const [routeId, setRouteId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [fareNaira, setFareNaira] = useState("150");
  const [priceModal, setPriceModal] = useState<{
    tripId: string;
    tripCode: string;
    fareNaira: string;
  } | null>(null);

  // Check-in form
  const [shiftVehicleId, setShiftVehicleId] = useState("");
  const [shiftDriverId, setShiftDriverId] = useState("");
  const [rankStopId, setRankStopId] = useState("");

  const access = staffCapabilities(user?.permissions ?? []);
  const canManageTrips = access.canManageTrips;
  const canCheckInOthers = access.canCheckInOthers;
  const canViewVehicles = access.canViewVehicles;
  const canViewDrivers = access.canViewDrivers;
  const canManageNetwork = access.canManageNetwork;

  const selectedRoute = routes.find((r) => r.id === routeId);
  const matchingActiveVehicles = vehicles.filter(
    (v) =>
      v.status === "ACTIVE" &&
      (!selectedRoute || v.category.toUpperCase() === selectedRoute.category.toUpperCase()),
  );
  const selectableVehicles = matchingActiveVehicles.length > 0 ? matchingActiveVehicles : vehicles;
  const selectableDrivers = drivers.filter((d) => d.status === "ACTIVE");

  const activeRoute =
    publishedRoutes?.find((route) => route.code === trips[0]?.routeCode) ??
    publishedRoutes?.[0] ??
    null;

  const refresh = useCallback(async () => {
    if (!user) return;
    const statusParam = tripStatusFilter || undefined;
    if (canManageTrips) {
      const r = await listTrips(tripPage, 20, statusParam);
      if (r.ok) {
        setTrips(r.data.items);
        setTripTotal(r.data.total);
      }
    } else {
      const r = await listMyTrips(tripPage, 20, statusParam);
      if (r.ok) {
        setTrips(r.data.items);
        setTripTotal(r.data.total);
      }
    }
    if (canCheckInOthers) {
      const s = await listShifts(shiftPage, 20, true);
      if (s.ok) {
        setShifts(s.data.items);
        setShiftTotal(s.data.total);
      }
    }
  }, [user, canManageTrips, canCheckInOthers, tripPage, tripStatusFilter, shiftPage]);

  const { connected } = useTransitStream(["trips"], refresh, Boolean(user));

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const toLocalInput = (d: Date) => {
        const pad = (n: number) => String(n).padStart(2, "0");
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      };
      const start = new Date(Date.now() + 5 * 60 * 1000);
      const end = new Date(Date.now() + 35 * 60 * 1000);
      setStartsAt((prev) => prev || toLocalInput(start));
      setEndsAt((prev) => prev || toLocalInput(end));
    });
    const statusParam = tripStatusFilter || undefined;
    getPublicRoutes().then((result) => {
      if (active) setPublishedRoutes(result.ok ? result.data : []);
    });
    if (canManageTrips) {
      listTrips(tripPage, 20, statusParam).then((r) => {
        if (active && r.ok) {
          setTrips(r.data.items);
          setTripTotal(r.data.total);
        }
      });
    } else {
      listMyTrips(tripPage, 20, statusParam).then((r) => {
        if (active && r.ok) {
          setTrips(r.data.items);
          setTripTotal(r.data.total);
        }
      });
    }
    if (canCheckInOthers) {
      listShifts(shiftPage, 20, true).then((s) => {
        if (active && s.ok) {
          setShifts(s.data.items);
          setShiftTotal(s.data.total);
        }
      });
    }
    if (canViewVehicles) {
      listVehicles(1, 50).then((r) => {
        if (active && r.ok) {
          setVehicles(r.data.items);
          if (r.data.items[0]) {
            setVehicleId((v) => v || r.data.items[0].id);
            setShiftVehicleId((v) => v || r.data.items[0].id);
          }
        }
      });
    }
    if (canViewDrivers) {
      listDrivers(1, 50).then((r) => {
        if (active && r.ok) {
          setDrivers(r.data.items);
          if (r.data.items[0]) {
            setDriverId((d) => d || r.data.items[0].id);
            setShiftDriverId((d) => d || r.data.items[0].id);
          }
        }
      });
    }
    if (canManageNetwork) {
      listRoutesAdmin(1, 50).then((r) => {
        if (active && r.ok) {
          setRoutes(r.data.items);
          if (r.data.items[0]) setRouteId((x) => x || r.data.items[0].id);
        }
      });
      listStops().then((r) => {
        if (active && r.ok) {
          const ranks = r.data.items.filter((s) => s.isRank);
          setStops(ranks);
          if (ranks[0]) setRankStopId((x) => x || ranks[0].id);
        }
      });
    }
    if (!canViewVehicles || !canManageNetwork) {
      getCheckInOptions().then((r) => {
        if (!active || !r.ok) return;
        if (!canViewVehicles) {
          const mappedVehicles: VehicleItem[] = r.data.vehicles.map((v) => ({
            id: v.id,
            code: v.code,
            plateNumber: v.plateNumber,
            category: v.category,
            capacity: v.capacity,
            status: "ACTIVE",
            statusChangedAt: "",
            operatorId: "",
          }));
          setVehicles(mappedVehicles);
          if (mappedVehicles[0]) {
            setVehicleId((v) => v || mappedVehicles[0].id);
            setShiftVehicleId((v) => v || mappedVehicles[0].id);
          }
        }
        if (!canManageNetwork) {
          const mappedStops: StopItem[] = r.data.rankStops.map((s) => ({
            id: s.id,
            code: s.code,
            name: s.name,
            zoneId: "",
            zoneCode: "",
            isRank: true,
          }));
          setStops(mappedStops);
          if (mappedStops[0]) setRankStopId((x) => x || mappedStops[0].id);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [user, canManageTrips, canCheckInOthers, canViewVehicles, canViewDrivers, canManageNetwork, tripPage, tripStatusFilter, shiftPage]);

  async function onCreateTrip(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const parsedFare = fareNaira.trim() ? Math.round(Number(fareNaira) * 100) : null;
    const res = await createTrip({
      routeId: routeId || null,
      vehicleId,
      driverId,
      startsAtUtc: new Date(startsAt).toISOString(),
      endsAtUtc: new Date(endsAt).toISOString(),
      source: "SCHEDULED",
      fareKobo: parsedFare && parsedFare > 0 ? parsedFare : null,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "Trip scheduled." });
    refresh();
  }

  async function onSaveTripPrice(e: FormEvent) {
    e.preventDefault();
    if (!priceModal) return;
    setMsg(null);
    const kobo = Math.round(Number(priceModal.fareNaira) * 100);
    const res = await updateTrip(priceModal.tripId, { fareKobo: kobo });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Updated price for ${priceModal.tripCode}.` });
    setPriceModal(null);
    refresh();
  }

  async function onTripAction(action: "start" | "complete" | "cancel", id: string) {
    setMsg(null);
    const res =
      action === "start"
        ? await startTrip(id)
        : action === "complete"
          ? await completeTrip(id)
          : await cancelTrip(id, "Cancelled from dispatch");
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Trip ${action}ed.` });
    refresh();
  }

  async function onCheckIn(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await checkInShift({
      driverId: canCheckInOthers ? shiftDriverId || null : null,
      vehicleId: shiftVehicleId,
      rankStopId: rankStopId || null,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "Shift checked in." });
    refresh();
  }

  async function onCheckOut(id: string) {
    setMsg(null);
    const res = await checkOutShift(id);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "Shift checked out." });
    refresh();
  }

  return (
    <AppShell scopeLabel="Dispatch" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Trips &amp; shifts</h1>
          <p className={styles.pageSub}>
            Track automatic booking trips and manage driver rank check-ins.
          </p>
        </div>
        <div className={styles.btnRow}>
          <LiveBadge connected={connected} />
          <button type="button" className={styles.btnSecondary} onClick={refresh}>
            Refresh
          </button>
        </div>
      </div>

      {msg ? (
        <div className={`${styles.alert} ${msg.kind === "ok" ? styles.alertOk : styles.alertError}`}>
          {msg.text}
        </div>
      ) : null}

      <div className={styles.tabBar} role="tablist">
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === "trips" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("trips")}
        >
          Trips ({trips.length})
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === "shifts" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("shifts")}
        >
          Shifts ({shifts.length})
        </button>
      </div>

      {loading ? (
        <div className={styles.card}>
          <TableSkeleton rows={5} cols={6} />
        </div>
      ) : (
        <TabPanel motionKey={tab}>
        {tab === "trips" ? (
        <>
          <div className={styles.card}>
            <div className={styles.cardTitle}>
              <span>{canManageTrips ? "All trips" : "My assigned trips"}</span>
              <select
                className={styles.select}
                value={tripStatusFilter}
                onChange={(e) => {
                  setTripStatusFilter(e.target.value);
                  setTripPage(1);
                }}
                aria-label="Filter trips by status"
              >
                <option value="">All statuses</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            {trips.length === 0 ? (
              <div className={styles.empty}>No trips found.</div>
            ) : (
              <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Trip</th>
                      <th>Route</th>
                      <th>Vehicle</th>
                      <th className={styles.num}>Price</th>
                      <th className={styles.num}>Seats booked</th>
                      <th>Status</th>
                      <th>Window</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trips.map((t) => (
                      <tr key={t.id}>
                        <td className={styles.mono}>{t.tripCode}</td>
                        <td>{t.routeCode}</td>
                        <td className={styles.mono}>
                          {t.vehicleCode ? `${t.vehicleCode}${t.vehiclePlate ? ` · ${t.vehiclePlate}` : ""}` : "—"}
                        </td>
                        <td className={styles.num}>
                          {t.fareKobo ? formatNaira(t.fareKobo) : "Route fare"}
                        </td>
                        <td className={styles.num}>
                          {t.confirmedSeats}/{t.vehicleCapacity ?? "—"}
                          {t.vehicleCapacity != null && t.confirmedSeats >= t.vehicleCapacity && t.status === "SCHEDULED"
                            ? " · Full" : ""}
                        </td>
                        <td>
                          <span className={styles.badge}>{t.status}</span>
                        </td>
                        <td>
                          {formatDateTime(t.startsAtUtc)} → {formatDateTime(t.endsAtUtc)}
                        </td>
                        <td>
                          {t.source === "BOOKING" ? (
                            <span className={styles.badge}>Automatic</span>
                          ) : (
                          <div className={styles.btnRow}>
                            {t.status === "SCHEDULED" ? (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                onClick={() => onTripAction("start", t.id)}
                              >
                                Start
                              </button>
                            ) : null}
                            {canManageTrips && t.status === "SCHEDULED" ? (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                onClick={() =>
                                  setPriceModal({
                                    tripId: t.id,
                                    tripCode: t.tripCode,
                                    fareNaira: t.fareKobo ? String(Math.round(t.fareKobo / 100)) : "150",
                                  })
                                }
                              >
                                Set price
                              </button>
                            ) : null}
                            {t.status === "IN_PROGRESS" ? (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                onClick={() => onTripAction("complete", t.id)}
                              >
                                Complete
                              </button>
                            ) : null}
                            {canManageTrips &&
                            (t.status === "SCHEDULED" || t.status === "IN_PROGRESS") ? (
                              <button
                                type="button"
                                className={styles.btnDanger}
                                onClick={() => onTripAction("cancel", t.id)}
                              >
                                Cancel
                              </button>
                            ) : null}
                          </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <PaginationBar
              page={tripPage}
              pageSize={20}
              total={tripTotal}
              onPageChange={setTripPage}
            />
          </div>

          {priceModal ? (
            <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="trip-price-modal-title">
              <div className={styles.modalCard}>
                <div className={styles.cardTitle}>
                  <h2 id="trip-price-modal-title">Set trip price</h2>
                </div>
                <p className={styles.pageSub}>
                  Trip <span className={styles.mono}>{priceModal.tripCode}</span>
                </p>
                <form onSubmit={onSaveTripPrice}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="trip-price-input">
                      Price per seat (₦)
                    </label>
                    <input
                      id="trip-price-input"
                      type="number"
                      min={10}
                      className={styles.input}
                      value={priceModal.fareNaira}
                      onChange={(e) =>
                        setPriceModal((m) => (m ? { ...m, fareNaira: e.target.value } : null))
                      }
                      required
                    />
                  </div>
                  <div className={styles.formActions}>
                    <button type="submit" className={styles.btnPrimary}>
                      Save price
                    </button>
                    <button
                      type="button"
                      className={styles.btnSecondary}
                      onClick={() => setPriceModal(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <div className={styles.card}>
            <div className={styles.cardTitle}>Check in for a shift</div>
            <form onSubmit={onCheckIn}>
              <div className={styles.formGrid}>
                {canCheckInOthers ? (
                  <div className={styles.field}>
                    <label className={styles.label}>Driver</label>
                    <select
                      className={styles.select}
                      value={shiftDriverId}
                      onChange={(e) => setShiftDriverId(e.target.value)}
                    >
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.licenceMasked} ({d.status})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                <div className={styles.field}>
                  <label className={styles.label}>Vehicle</label>
                  {vehicles.length > 0 ? (
                    <select
                      className={styles.select}
                      value={shiftVehicleId}
                      onChange={(e) => setShiftVehicleId(e.target.value)}
                      required
                    >
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.code} · {v.plateNumber}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className={`${styles.input} ${styles.mono}`}
                      placeholder="Vehicle UUID"
                      value={shiftVehicleId}
                      onChange={(e) => setShiftVehicleId(e.target.value)}
                      required
                    />
                  )}
                </div>
                {stops.length > 0 ? (
                  <div className={styles.field}>
                    <label className={styles.label}>Rank stop</label>
                    <select
                      className={styles.select}
                      value={rankStopId}
                      onChange={(e) => setRankStopId(e.target.value)}
                    >
                      {stops.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} · {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>
              <div className={styles.formActions}>
                <button type="submit" className={styles.btnPrimary}>
                  Check in
                </button>
              </div>
            </form>
          </div>

          <div className={styles.card}>
            <div className={styles.cardTitle}>Open shifts</div>
            {shifts.length === 0 ? (
              <div className={styles.empty}>No open shifts in view.</div>
            ) : (
              <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Shift</th>
                      <th>Rank</th>
                      <th>Started</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shifts.map((s) => (
                      <tr key={s.id}>
                        <td className={styles.mono}>{s.id.slice(0, 8)}</td>
                        <td>{s.rankStopCode ?? "—"}</td>
                        <td>{formatDateTime(s.startedAtUtc)}</td>
                        <td>
                          {!s.endedAtUtc ? (
                            <button
                              type="button"
                              className={styles.btnDanger}
                              onClick={() => onCheckOut(s.id)}
                            >
                              Check out
                            </button>
                          ) : (
                            "Closed"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <PaginationBar
              page={shiftPage}
              pageSize={20}
              total={shiftTotal}
              onPageChange={setShiftPage}
            />
          </div>
        </>
        )}
        </TabPanel>
      )}
    </AppShell>
  );
}
