"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app/AppShell";
import { RouteSequence } from "@/components/RouteSequence";
import { TabPanel } from "@/components/ui/MotionPrimitives";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useStaffSession } from "@/components/app/useStaffSession";
import styles from "@/components/app/framed-sheet.module.css";
import { staffCapabilities } from "@/lib/staff-access";
import {
  approveFare,
  changeVehicleStatus,
  createDriver,
  createRoute,
  createVehicle,
  formatNaira,
  hasPermission,
  listDrivers,
  listFaresAdmin,
  listOperators,
  listRoutesAdmin,
  listStops,
  listVehicles,
  listZones,
  proposeFare,
  rejectFare,
  submitFare,
  updateDriver,
  type DriverItem,
  type FareAdminItem,
  type OperatorItem,
  type RouteAdminItem,
  type StopItem,
  type VehicleItem,
  type ZoneItem,
} from "@/lib/app-api";
import { FUNAAB_STOPS, findShortestCampusRoute, type VehicleClass } from "@/lib/funaab-router";

function validatePlateInput(raw: string): { ok: true; normalized: string } | { ok: false; message: string } {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) {
    return { ok: false, message: "A plate number is required." };
  }
  const normalized = trimmed.replace(/[\s-]+/g, "");
  if (!/^[A-Z0-9]+$/.test(normalized)) {
    return {
      ok: false,
      message: "Plate number may only contain letters, digits, spaces, or hyphens (e.g. OGN-421-KA).",
    };
  }
  if (normalized.length < 6 || normalized.length > 9) {
    return {
      ok: false,
      message: "Plate number must be 6 to 9 letters and digits (e.g. OGN-421-KA).",
    };
  }
  if (!/[A-Z]/.test(normalized) || !/[0-9]/.test(normalized)) {
    return {
      ok: false,
      message: "Plate number must include both letters and digits (e.g. OGN-421-KA).",
    };
  }
  return { ok: true, normalized };
}

export default function FleetFaresPage() {
  const { user, loading, nav } = useStaffSession({
    requiredAnyPermissions: [
      "vehicles:view",
      "vehicles:manage",
      "fares:propose",
      "fares:approve",
      "network:manage",
    ],
  });
  const [tab, setTab] = useState<"vehicles" | "drivers" | "fares" | "routes">("vehicles");
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [drivers, setDrivers] = useState<DriverItem[]>([]);
  const [operators, setOperators] = useState<OperatorItem[]>([]);
  const [zones, setZones] = useState<ZoneItem[]>([]);
  const [routes, setRoutes] = useState<RouteAdminItem[]>([]);
  const [dbStops, setDbStops] = useState<StopItem[]>([]);
  const [fares, setFares] = useState<FareAdminItem[]>([]);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const access = staffCapabilities(user?.permissions ?? []);
  const canViewVehicles = access.canViewVehicles;
  const canManageVehicles = access.canManageVehicles;
  const canViewDrivers = access.canViewDrivers;
  const canManageDrivers = access.canManageDrivers;
  const canProposeFares = access.canProposeFares;
  const canApproveFares = access.canApproveFares;
  const canManageNetwork = access.canManageNetwork;

  // Add vehicle form
  const [vehCategory, setVehCategory] = useState<VehicleClass>("KEKE");
  const [vehPlate, setVehPlate] = useState("");
  const [vehCapacity, setVehCapacity] = useState("4");
  const [vehDriverId, setVehDriverId] = useState("");
  const [vehOperatorId, setVehOperatorId] = useState("");

  // Add driver form
  const [drvOperatorId, setDrvOperatorId] = useState("");
  const [drvExpiry, setDrvExpiry] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverEmail, setDriverEmail] = useState("");
  const [driverPhone, setDriverPhone] = useState("");

  // Propose / publish fare
  const [fareScope, setFareScope] = useState<"ROUTE" | "ZONE_PAIR">("ROUTE");
  const [fareRouteId, setFareRouteId] = useState("");
  const [categoryPrices, setCategoryPrices] = useState<Record<VehicleClass, string>>({
    KEKE: "150",
    CAB: "500",
    SHUTTLE: "200",
  });
  const [savingCategory, setSavingCategory] = useState<VehicleClass | null>(null);
  const [locCategory, setLocCategory] = useState<VehicleClass>("KEKE");
  const [locLabel, setLocLabel] = useState<string>(FUNAAB_STOPS[0].name);
  const [locPrice, setLocPrice] = useState("");
  const [savingLocFare, setSavingLocFare] = useState(false);
  const [fareCategory, setFareCategory] = useState<VehicleClass>("KEKE");
  const [fareFromZoneId, setFareFromZoneId] = useState("");
  const [fareToZoneId, setFareToZoneId] = useState("");
  const [fareNaira, setFareNaira] = useState("150");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [publishNow, setPublishNow] = useState(true);
  const selectedRoute = routes.find((route) => route.id === fareRouteId);

  // Auto-build route state
  const [newRouteCode, setNewRouteCode] = useState("");
  const [newRouteName, setNewRouteName] = useState("");
  const [newRouteCategory, setNewRouteCategory] = useState<VehicleClass>("KEKE");
  const [originStopCode, setOriginStopCode] = useState("GATE");
  const [destStopCode, setDestStopCode] = useState("SEN");
  const [plannedStops, setPlannedStops] = useState<
    { stopCode: string; stopName: string; seq: number; minsFromStart: number }[]
  >([]);
  const [plannedRoads, setPlannedRoads] = useState<string[]>([]);
  const [plannedDistance, setPlannedDistance] = useState<number>(0);

  async function refresh() {
    if (!user) return;
    if (canViewVehicles) {
      const [v, op] = await Promise.all([listVehicles(1, 50), listOperators()]);
      if (v.ok) setVehicles(v.data.items);
      if (op.ok) {
        setOperators(op.data.items);
        if (op.data.items[0]) {
          setVehOperatorId((x) => x || op.data.items[0].id);
          setDrvOperatorId((x) => x || op.data.items[0].id);
        }
      }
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
      const [r, s, z] = await Promise.all([listRoutesAdmin(1, 50), listStops(), listZones()]);
      if (r.ok) {
        setRoutes(r.data.items);
        if (r.data.items[0]) setFareRouteId((x) => x || r.data.items[0].id);
      }
      if (s.ok) setDbStops(s.data.items);
      if (z.ok) {
        setZones(z.data.items);
        if (z.data.items[0]) setFareFromZoneId((x) => x || z.data.items[0].id);
        if (z.data.items[1]) setFareToZoneId((x) => x || z.data.items[1].id);
      }
    }
  }

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const today = new Date().toISOString().slice(0, 10);
      const nextYear = new Date(Date.now() + 365 * 86400 * 1000).toISOString().slice(0, 10);
      setEffectiveFrom((prev) => prev || today);
      setDrvExpiry((prev) => prev || nextYear);
    });
    if (canViewVehicles) {
      listVehicles(1, 50).then((v) => {
        if (active && v.ok) setVehicles(v.data.items);
      });
    }
    if (canViewVehicles || canManageVehicles || canManageDrivers) {
      listOperators().then((op) => {
        if (active && op.ok) {
          setOperators(op.data.items);
          if (op.data.items[0]) {
            setVehOperatorId((x) => x || op.data.items[0].id);
            setDrvOperatorId((x) => x || op.data.items[0].id);
          }
        }
      });
    }
    if (canViewDrivers) {
      listDrivers(1, 50).then((d) => {
        if (active && d.ok) {
          setDrivers(d.data.items);
          if (d.data.items[0]) {
            setVehDriverId((x) => x || d.data.items[0].id);
          }
        }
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
      listStops().then((s) => {
        if (active && s.ok) setDbStops(s.data.items);
      });
      listZones().then((z) => {
        if (active && z.ok) {
          setZones(z.data.items);
          if (z.data.items[0]) setFareFromZoneId((x) => x || z.data.items[0].id);
          if (z.data.items[1]) setFareToZoneId((x) => x || z.data.items[1].id);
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

  async function onCreateVehicle(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const plateCheck = validatePlateInput(vehPlate);
    if (!plateCheck.ok) {
      setMsg({ kind: "err", text: plateCheck.message });
      return;
    }
    const selectedDriver = drivers.find((d) => d.id === vehDriverId);
    const resolvedOperatorId = selectedDriver?.operatorId ?? (vehOperatorId || null);
    const res = await createVehicle({
      plateNumber: plateCheck.normalized,
      category: vehCategory,
      capacity: Number(vehCapacity),
      operatorId: resolvedOperatorId,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Vehicle ${res.data.code ?? "new"} added (${plateCheck.normalized}).` });
    setVehPlate("");
    refresh();
  }

  async function onCreateDriver(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await createDriver({
      name: driverName.trim(),
      email: driverEmail.trim(),
      phone: driverPhone.trim() || null,
      operatorId: drvOperatorId || null,
      licenceExpiry: drvExpiry,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    const registration = res.data.licenceNumber
      ? `Driver registered (${res.data.licenceNumber}).`
      : "Driver registered.";
    setMsg(res.data.welcomeEmailSent === false
      ? { kind: "err", text: `${registration} The welcome email could not be sent. The driver can request a new password link from sign-in.` }
      : { kind: "ok", text: res.data.welcomeEmailSent ? `${registration} Welcome email sent.` : registration });
    setDriverName("");
    setDriverEmail("");
    setDriverPhone("");
    refresh();
  }

  async function onDriverStatus(id: string, status: "ACTIVE" | "SUSPENDED") {
    setMsg(null);
    const res = await updateDriver(id, { status });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Driver status set to ${status}.` });
    refresh();
  }

  async function onProposeFare(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await proposeFare({
      scope: fareScope,
      routeId: fareScope === "ROUTE" ? fareRouteId : null,
      category: fareScope === "ZONE_PAIR" ? fareCategory : null,
      fromZoneId: fareScope === "ZONE_PAIR" ? fareFromZoneId : null,
      toZoneId: fareScope === "ZONE_PAIR" ? fareToZoneId : null,
      amountKobo: Math.round(Number(fareNaira) * 100),
      effectiveFrom,
      publishImmediately: canApproveFares && publishNow,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({
      kind: "ok",
      text: canApproveFares && publishNow ? "Fare published." : "Fare draft created.",
    });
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

  async function onSaveVehicleTypePrice(cat: VehicleClass) {
    setMsg(null);
    const nairaVal = Number(categoryPrices[cat]);
    if (!Number.isFinite(nairaVal) || nairaVal <= 0) {
      setMsg({ kind: "err", text: `Enter a valid ${cat} fare in Naira.` });
      return;
    }
    setSavingCategory(cat);
    const res = await proposeFare({
      scope: "CATEGORY",
      routeId: null,
      category: cat,
      fromZoneId: null,
      toZoneId: null,
      amountKobo: Math.round(nairaVal * 100),
      effectiveFrom: effectiveFrom || new Date().toISOString().slice(0, 10),
      publishImmediately: true,
    });
    setSavingCategory(null);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `${cat} flat fare published at ${formatNaira(Math.round(nairaVal * 100))}.` });
    refresh();
  }

  async function onSaveLocationFare(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const trimmedLoc = locLabel.trim();
    const nairaVal = Number(locPrice);
    if (!trimmedLoc) {
      setMsg({ kind: "err", text: "Enter a destination or location name (e.g. Camp Junction)." });
      return;
    }
    if (!Number.isFinite(nairaVal) || nairaVal <= 0) {
      setMsg({ kind: "err", text: "Enter a valid fare amount in Naira." });
      return;
    }
    setSavingLocFare(true);
    const res = await proposeFare({
      scope: "CATEGORY",
      routeId: null,
      category: locCategory,
      fromZoneId: null,
      toZoneId: null,
      amountKobo: Math.round(nairaVal * 100),
      effectiveFrom: effectiveFrom || new Date().toISOString().slice(0, 10),
      publishImmediately: true,
      locationLabel: trimmedLoc,
    });
    setSavingLocFare(false);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `${locCategory} (${trimmedLoc}) fare published at ${formatNaira(Math.round(nairaVal * 100))}.` });
    setLocPrice("");
    refresh();
  }

  function onAutoDetermineRoute() {
    setMsg(null);
    const plan = findShortestCampusRoute(originStopCode, destStopCode, newRouteCategory);
    if (!plan || plan.stops.length < 2) {
      setMsg({ kind: "err", text: "Select two distinct FUNAAB stops to compute a route." });
      return;
    }

    setPlannedStops(
      plan.stops.map((s) => ({
        stopCode: s.stopCode,
        stopName: s.stopName,
        seq: s.seq,
        minsFromStart: s.minsFromStart,
      })),
    );
    setPlannedRoads(plan.roadNames);
    setPlannedDistance(plan.totalDistanceMeters);
    if (!newRouteCode.trim()) {
      const prefix = newRouteCategory === "KEKE" ? "KK" : newRouteCategory === "CAB" ? "CB" : "SH";
      setNewRouteCode(`${prefix}-${originStopCode}-${destStopCode}`.slice(0, 16));
    }
    if (!newRouteName.trim()) {
      const fromName = plan.stops[0].stopName.split("(")[0].trim();
      const toName = plan.stops[plan.stops.length - 1].stopName.split("(")[0].trim();
      setNewRouteName(`${fromName} to ${toName}`);
    }
  }

  async function onCreateRoute(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (plannedStops.length < 2) {
      setMsg({ kind: "err", text: "Click 'Auto-determine stops & times' first." });
      return;
    }

    const dbByCode = new Map(dbStops.map((s) => [s.code.toUpperCase(), s.id]));
    const mapped: { stopId: string; seq: number; minsFromStart: number }[] = [];
    const missing: string[] = [];

    for (const s of plannedStops) {
      const id = dbByCode.get(s.stopCode.toUpperCase());
      if (id) {
        mapped.push({ stopId: id, seq: mapped.length + 1, minsFromStart: s.minsFromStart });
      } else {
        missing.push(s.stopCode);
      }
    }

    if (mapped.length < 2) {
      setMsg({
        kind: "err",
        text: `Stops (${missing.join(", ")}) are not seeded in the database yet. Run 'dotnet run -- seed' first.`,
      });
      return;
    }

    const res = await createRoute({
      code: newRouteCode.trim().toUpperCase(),
      name: newRouteName.trim(),
      category: newRouteCategory,
      description: `Via ${plannedRoads.join(" -> ")}`,
      stops: mapped,
    });

    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }

    setMsg({ kind: "ok", text: `Route ${newRouteCode.trim().toUpperCase()} created.` });
    setNewRouteCode("");
    setNewRouteName("");
    setPlannedStops([]);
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
        {canManageNetwork ? (
          <button
            type="button"
            className={`${styles.tabBtn} ${tab === "routes" ? styles.tabBtnActive : ""}`}
            onClick={() => setTab("routes")}
          >
            Routes &amp; builder ({routes.length})
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className={styles.card}>
          <TableSkeleton rows={5} cols={5} />
        </div>
      ) : (
        <TabPanel motionKey={tab}>
        {tab === "vehicles" ? (
        <>
          {canManageVehicles ? (
            <div className={styles.card}>
              <div className={styles.cardTitle}>Add vehicle</div>
              <form onSubmit={onCreateVehicle}>
                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label}>Category</label>
                    <select
                      className={styles.select}
                      value={vehCategory}
                      onChange={(e) => {
                        const cat = e.target.value as VehicleClass;
                        setVehCategory(cat);
                        setVehCapacity(cat === "SHUTTLE" ? "8" : "4");
                      }}
                    >
                      <option value="KEKE">KEKE</option>
                      <option value="CAB">CAB</option>
                      <option value="SHUTTLE">SHUTTLE</option>
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Vehicle code</label>
                    <input
                      className={`${styles.input} ${styles.mono}`}
                      value={`Auto (${vehCategory === "KEKE" ? "KK" : vehCategory === "CAB" ? "CB" : "SH"}-###)`}
                      readOnly
                      disabled
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Plate number (e.g. OGN-421-KA)</label>
                    <input
                      className={`${styles.input} ${styles.mono}`}
                      placeholder="OGN-421-KA"
                      value={vehPlate}
                      onChange={(e) => setVehPlate(e.target.value.toUpperCase())}
                      required
                    />
                    {vehPlate.trim() && !validatePlateInput(vehPlate).ok ? (
                      <span className={styles.fieldHint}>
                        {(validatePlateInput(vehPlate) as { ok: false; message: string }).message}
                      </span>
                    ) : null}
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Seat capacity</label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      className={styles.input}
                      value={vehCapacity}
                      onChange={(e) => setVehCapacity(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Registered driver (ownership)</label>
                    <select
                      className={styles.select}
                      value={vehDriverId}
                      onChange={(e) => setVehDriverId(e.target.value)}
                    >
                      {drivers.length === 0 ? (
                        <option value="">No drivers yet (default union ownership)</option>
                      ) : (
                        drivers.map((d) => {
                          const op = operators.find((o) => o.id === d.operatorId);
                          const ownerLabel = op
                            ? op.kind === "INDEPENDENT"
                              ? "Personal"
                              : op.kind === "UNIVERSITY"
                                ? "University"
                                : "Cooperative"
                            : "Union";
                          return (
                            <option key={d.id} value={d.id}>
                              {d.licenceMasked} · {ownerLabel} ({d.status})
                            </option>
                          );
                        })
                      )}
                    </select>
                  </div>
                </div>
                <div className={styles.formActions}>
                  <button type="submit" className={styles.btnPrimary}>
                    Add vehicle
                  </button>
                </div>
              </form>
            </div>
          ) : null}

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
        </>
      ) : tab === "drivers" ? (
        <>
          {canManageDrivers ? (
            <div className={styles.card}>
              <div className={styles.cardTitle}>Add driver</div>
              <p className={styles.pageSub}>Use an address the driver can access. KeCaS sends sign-in instructions to this address.</p>
              <form onSubmit={onCreateDriver}>
                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="driver-name">Driver name</label>
                    <input id="driver-name" className={styles.input} value={driverName}
                      onChange={(e) => setDriverName(e.target.value)} maxLength={120} required />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="driver-email">Driver email</label>
                    <input id="driver-email" type="email" className={styles.input} value={driverEmail}
                      onChange={(e) => setDriverEmail(e.target.value)} maxLength={254} required />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="driver-phone">Driver phone (optional)</label>
                    <input id="driver-phone" type="tel" className={styles.input} value={driverPhone}
                      onChange={(e) => setDriverPhone(e.target.value)} maxLength={32} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Ownership / Operator</label>
                    <select
                      className={styles.select}
                      value={drvOperatorId}
                      onChange={(e) => setDrvOperatorId(e.target.value)}
                    >
                      {operators.length === 0 ? (
                        <option value="">Default union operator (auto)</option>
                      ) : (
                        operators.map((op) => (
                          <option key={op.id} value={op.id}>
                            {op.kind === "INDEPENDENT"
                              ? "Personal / Independent"
                              : op.kind === "UNIVERSITY"
                                ? "University owned"
                                : "Cooperative"}{" "}
                            ({op.name})
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Licence number</label>
                    <input
                      className={`${styles.input} ${styles.mono}`}
                      value="Auto (FUNAAB-DRV-###)"
                      readOnly
                      disabled
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Licence expiry</label>
                    <input
                      type="date"
                      className={styles.input}
                      value={drvExpiry}
                      onChange={(e) => setDrvExpiry(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className={styles.formActions}>
                  <button type="submit" className={styles.btnPrimary}>
                    Add driver
                  </button>
                </div>
              </form>
            </div>
          ) : null}

          <div className={styles.card}>
            {drivers.length === 0 ? (
              <div className={styles.empty}>No drivers in view.</div>
            ) : (
              <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Driver</th>
                      <th>Licence (masked)</th>
                      <th>Expiry</th>
                      <th>Status</th>
                      {canManageDrivers ? <th>Actions</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {drivers.map((d) => (
                      <tr key={d.id}>
                        <td>{d.name ?? d.id.slice(0, 8)}</td>
                        <td className={styles.mono}>{d.licenceMasked}</td>
                        <td className={styles.mono}>{d.licenceExpiry}</td>
                        <td>
                          <span className={styles.badge}>{d.status}</span>
                        </td>
                        {canManageDrivers ? (
                          <td>
                            <div className={styles.btnRow}>
                              {d.status !== "ACTIVE" ? (
                                <button
                                  type="button"
                                  className={styles.btnSecondary}
                                  onClick={() => onDriverStatus(d.id, "ACTIVE")}
                                >
                                  Reinstate
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className={styles.btnDanger}
                                  onClick={() => onDriverStatus(d.id, "SUSPENDED")}
                                >
                                  Suspend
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
        </>
      ) : tab === "fares" ? (
        <>
          {canApproveFares ? (
            <div className={styles.card}>
              <div className={styles.cardTitle}>Vehicle Type Prices (KEKE / CAB / SHUTTLE)</div>
              <p className={styles.pageSub} style={{ marginBottom: "0.75rem" }}>
                Set the flat per-seat price shown to passengers on the homepage and boarding desk. Saving immediately publishes the new price.
              </p>
              <div className={styles.formGrid}>
                {(["KEKE", "CAB", "SHUTTLE"] as const).map((cat) => {
                  const published = fares.find(
                    (f) => f.status === "PUBLISHED" && f.scope === "category" && f.category === cat && !f.locationLabel,
                  );
                  return (
                    <div className={styles.field} key={cat}>
                      <label className={styles.label}>
                        {cat} ({cat === "SHUTTLE" ? "8 seats" : "4 seats"}) ·{" "}
                        {published ? `Current: ${formatNaira(published.amountKobo)}` : "Not set"}
                      </label>
                      <div className={styles.btnRow}>
                        <input
                          type="number"
                          min={10}
                          className={styles.input}
                          value={categoryPrices[cat]}
                          onChange={(e) =>
                            setCategoryPrices((prev) => ({ ...prev, [cat]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className={styles.btnPrimary}
                          disabled={savingCategory === cat}
                          onClick={() => onSaveVehicleTypePrice(cat)}
                        >
                          {savingCategory === cat ? "Saving…" : "Update price"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {canApproveFares ? (
            <div className={styles.card}>
              <div className={styles.cardTitle}>Special Location Prices</div>
              <p className={styles.pageSub} style={{ marginBottom: "0.75rem" }}>
                Add destination-specific prices that differ from the normal vehicle rate (e.g. Camp Junction, Town Park, Harmony).
              </p>
              <form onSubmit={onSaveLocationFare}>
                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label}>Vehicle class</label>
                    <select
                      className={styles.select}
                      value={locCategory}
                      onChange={(e) => setLocCategory(e.target.value as VehicleClass)}
                    >
                      <option value="KEKE">KEKE</option>
                      <option value="CAB">CAB</option>
                      <option value="SHUTTLE">SHUTTLE</option>
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Location / destination (from campus map)</label>
                    <select
                      className={styles.select}
                      value={locLabel}
                      onChange={(e) => setLocLabel(e.target.value)}
                      required
                    >
                      {FUNAAB_STOPS.map((stop) => (
                        <option key={stop.code} value={stop.name}>
                          {stop.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Price (₦)</label>
                    <input
                      type="number"
                      min={10}
                      className={styles.input}
                      placeholder="350"
                      value={locPrice}
                      onChange={(e) => setLocPrice(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className={styles.formActions}>
                  <button type="submit" className={styles.btnPrimary} disabled={savingLocFare}>
                    {savingLocFare ? "Saving…" : "Set location price"}
                  </button>
                </div>
              </form>
            </div>
          ) : null}

          {canProposeFares && canManageNetwork && (routes.length > 0 || zones.length > 1) ? (
            <div className={styles.card}>
              <div className={styles.cardTitle}>Set &amp; publish fare</div>
              <form onSubmit={onProposeFare}>
                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label}>Scope</label>
                    <select
                      className={styles.select}
                      value={fareScope}
                      onChange={(e) => setFareScope(e.target.value as "ROUTE" | "ZONE_PAIR")}
                    >
                      <option value="ROUTE">Route fare</option>
                      <option value="ZONE_PAIR">Zone-to-zone fare</option>
                    </select>
                  </div>
                  {fareScope === "ROUTE" ? (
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
                  ) : (
                    <>
                      <div className={styles.field}>
                        <label className={styles.label}>Vehicle class</label>
                        <select
                          className={styles.select}
                          value={fareCategory}
                          onChange={(e) => setFareCategory(e.target.value as VehicleClass)}
                        >
                          <option value="KEKE">KEKE</option>
                          <option value="CAB">CAB</option>
                          <option value="SHUTTLE">SHUTTLE</option>
                        </select>
                      </div>
                      <div className={styles.field}>
                        <label className={styles.label}>From zone</label>
                        <select
                          className={styles.select}
                          value={fareFromZoneId}
                          onChange={(e) => setFareFromZoneId(e.target.value)}
                        >
                          {zones.map((z) => (
                            <option key={z.id} value={z.id}>
                              {z.code} · {z.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className={styles.field}>
                        <label className={styles.label}>To zone</label>
                        <select
                          className={styles.select}
                          value={fareToZoneId}
                          onChange={(e) => setFareToZoneId(e.target.value)}
                        >
                          {zones.map((z) => (
                            <option key={z.id} value={z.id}>
                              {z.code} · {z.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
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
                {canApproveFares ? (
                  <label
                    className={styles.label}
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", marginTop: "0.75rem" }}
                  >
                    <input
                      type="checkbox"
                      checked={publishNow}
                      onChange={(e) => setPublishNow(e.target.checked)}
                    />
                    Publish immediately (active for passengers right away)
                  </label>
                ) : null}
                {fareScope === "ROUTE" && selectedRoute ? (
                  <div className={styles.bookingRoute}>
                    <div className={styles.cardTitle}>Route sequence</div>
                    <RouteSequence route={selectedRoute} orientation="horizontal" compact />
                  </div>
                ) : null}
                <div className={styles.formActions}>
                  <button type="submit" className={styles.btnPrimary}>
                    {canApproveFares && publishNow ? "Publish fare" : "Create draft fare"}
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
                              : f.locationLabel
                                ? `${f.category ?? ""} · ${f.locationLabel}`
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
      ) : (
        <>
          <div className={styles.card}>
            <div className={styles.cardTitle}>Auto-build route along FUNAAB roads</div>
            <form onSubmit={onCreateRoute}>
              <div className={styles.formGrid}>
                <div className={styles.field}>
                  <label className={styles.label}>Origin stop</label>
                  <select
                    className={styles.select}
                    value={originStopCode}
                    onChange={(e) => setOriginStopCode(e.target.value)}
                  >
                    {FUNAAB_STOPS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} · {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Destination stop</label>
                  <select
                    className={styles.select}
                    value={destStopCode}
                    onChange={(e) => setDestStopCode(e.target.value)}
                  >
                    {FUNAAB_STOPS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} · {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Vehicle class</label>
                  <select
                    className={styles.select}
                    value={newRouteCategory}
                    onChange={(e) => setNewRouteCategory(e.target.value as VehicleClass)}
                  >
                    <option value="KEKE">KEKE</option>
                    <option value="CAB">CAB</option>
                    <option value="SHUTTLE">SHUTTLE</option>
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Route code (max 16 chars)</label>
                  <input
                    className={`${styles.input} ${styles.mono}`}
                    value={newRouteCode}
                    onChange={(e) => setNewRouteCode(e.target.value)}
                    maxLength={16}
                    placeholder="KK-GATE-SEN"
                    required
                  />
                </div>
                <div className={`${styles.field} ${styles.fieldFull}`}>
                  <label className={styles.label}>Route name</label>
                  <input
                    className={styles.input}
                    value={newRouteName}
                    onChange={(e) => setNewRouteName(e.target.value)}
                    placeholder="Main Gate to Senate Building"
                    required
                  />
                </div>
              </div>

              <div className={styles.formActions}>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={onAutoDetermineRoute}
                >
                  Auto-determine stops &amp; times along FUNAAB roads
                </button>
                <button
                  type="submit"
                  className={styles.btnPrimary}
                  disabled={plannedStops.length < 2}
                >
                  Save route
                </button>
              </div>
            </form>

            {plannedStops.length > 0 ? (
              <div className={styles.bookingRoute}>
                <div className={styles.cardTitle}>
                  <span>
                    Computed path: {(plannedDistance / 1000).toFixed(2)} km ·{" "}
                    {plannedStops[plannedStops.length - 1].minsFromStart} min
                  </span>
                  <span className={styles.mono}>{plannedRoads.join(" → ")}</span>
                </div>
                <RouteSequence
                  route={{
                    code: newRouteCode || "PREVIEW",
                    name: newRouteName || "Preview",
                    stops: plannedStops,
                  }}
                  orientation="horizontal"
                  compact
                />
              </div>
            ) : null}
          </div>

          <div className={styles.card}>
            <div className={styles.cardTitle}>Existing routes ({routes.length})</div>
            {routes.length === 0 ? (
              <div className={styles.empty}>No routes found.</div>
            ) : (
              <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Name</th>
                      <th>Category</th>
                      <th className={styles.num}>Stops</th>
                      <th>Active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {routes.map((r) => (
                      <tr key={r.id}>
                        <td className={styles.mono}>{r.code}</td>
                        <td>{r.name}</td>
                        <td>{r.category}</td>
                        <td className={styles.num}>{r.stops.length}</td>
                        <td>
                          <span className={styles.badge}>{r.isActive ? "ACTIVE" : "INACTIVE"}</span>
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
      </TabPanel>
      )}
    </AppShell>
  );
}
