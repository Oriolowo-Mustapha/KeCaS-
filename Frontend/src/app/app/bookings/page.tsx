"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app/AppShell";
import { LiveBadge } from "@/components/app/LiveBadge";
import { PaginationBar } from "@/components/app/PaginationBar";
import { useStaffSession } from "@/components/app/useStaffSession";
import { useTransitStream } from "@/components/app/useTransitStream";
import styles from "@/components/app/framed-sheet.module.css";
import {
  completeBooking,
  confirmBooking,
  formatDateTime,
  formatNaira,
  hasPermission,
  listBookings,
  listPayments,
  noShowBooking,
  recordPayment,
  rejectBooking,
  verifyRideCode,
  type BookingItem,
  type PaymentItem,
  type VerifyRideCodeResponse,
} from "@/lib/app-api";

const PAGE_SIZE = 20;

export default function BookingsPaymentsPage() {
  const { user, loading, nav } = useStaffSession({
    requiredAnyPermissions: ["bookings:manage", "payments:record"],
  });
  const [tab, setTab] = useState<"bookings" | "payments">("bookings");
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [bookingTotal, setBookingTotal] = useState(0);
  const [bookingPage, setBookingPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Reason modal state for reject / no-show
  const [reasonModal, setReasonModal] = useState<{
    action: "reject" | "noshow";
    booking: BookingItem;
  } | null>(null);
  const [reasonText, setReasonText] = useState("");

  // Ride code / QR verification
  const [verifyCodeInput, setVerifyCodeInput] = useState("");
  const [markBoarded, setMarkBoarded] = useState(true);
  const [verifyResult, setVerifyResult] = useState<VerifyRideCodeResponse | null>(null);

  // Payment form
  const [bookingId, setBookingId] = useState("");
  const [amountNaira, setAmountNaira] = useState("120");
  const [method, setMethod] = useState<"CASH" | "TRANSFER" | "POS">("CASH");
  const [reference, setReference] = useState("");

  const canManageBookings = hasPermission(user, "bookings:manage");
  const canRecordPayments = hasPermission(user, "payments:record");

  const refresh = useCallback(async () => {
    if (!user) return;
    if (canManageBookings) {
      const b = await listBookings(bookingPage, PAGE_SIZE, statusFilter || undefined);
      if (b.ok) {
        setBookings(b.data.items);
        setBookingTotal(b.data.total);
      }
    }
    if (canRecordPayments) {
      const p = await listPayments(1, 30);
      if (p.ok) setPayments(p.data.items);
    }
  }, [user, canManageBookings, canRecordPayments, bookingPage, statusFilter]);

  const { connected } = useTransitStream(["bookings", "payments"], refresh, Boolean(user));

  useEffect(() => {
    if (!user) return;
    let active = true;
    if (canManageBookings) {
      listBookings(bookingPage, PAGE_SIZE, statusFilter || undefined).then((b) => {
        if (active && b.ok) {
          setBookings(b.data.items);
          setBookingTotal(b.data.total);
        }
      });
    }
    if (canRecordPayments) {
      listPayments(1, 30).then((p) => {
        if (active && p.ok) setPayments(p.data.items);
      });
    }
    return () => {
      active = false;
    };
  }, [user, canManageBookings, canRecordPayments, bookingPage, statusFilter]);

  async function onBookingAction(
    action: "confirm" | "complete",
    id: string,
  ) {
    setMsg(null);
    const res =
      action === "confirm"
        ? await confirmBooking(id)
        : await completeBooking(id);

    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Booking updated (${action}).` });
    refresh();
  }

  async function onSubmitReason(e: FormEvent) {
    e.preventDefault();
    if (!reasonModal) return;
    setMsg(null);
    const trimmed = reasonText.trim();
    const res =
      reasonModal.action === "reject"
        ? await rejectBooking(reasonModal.booking.id, trimmed || "Rank capacity full")
        : await noShowBooking(reasonModal.booking.id, trimmed || "Passenger did not board");

    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }

    setMsg({
      kind: "ok",
      text: `Booking ${reasonModal.booking.bookingCode} marked ${reasonModal.action === "reject" ? "rejected" : "no-show"}.`,
    });
    setReasonModal(null);
    setReasonText("");
    refresh();
  }

  async function onVerifyCode(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setVerifyResult(null);
    const res = await verifyRideCode({
      code: verifyCodeInput.trim(),
      markBoarded,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setVerifyResult(res.data);
    if (res.data.boardedNow) {
      refresh();
    }
  }

  const filteredBookings = searchQuery.trim()
    ? bookings.filter((b) => {
        const q = searchQuery.trim().toLowerCase();
        return (
          b.bookingCode.toLowerCase().includes(q) ||
          (b.rideCode ?? "").toLowerCase().includes(q)
        );
      })
    : bookings;

  async function onRecordPayment(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const kobo = Math.round(Number(amountNaira) * 100);
    const res = await recordPayment({
      bookingId: bookingId.trim() || null,
      amountKobo: kobo,
      method,
      status: "SUCCESSFUL",
      reference: reference.trim() || null,
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "Payment recorded in ledger." });
    setReference("");
    refresh();
  }

  return (
    <AppShell scopeLabel="Bookings & payments" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Bookings &amp; payments</h1>
          <p className={styles.pageSub}>
            Assigned rides, boarding pass verification, and cash, transfer or POS fares.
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

      <div className={styles.tabBar}>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === "bookings" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("bookings")}
        >
          Bookings ({bookings.length})
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === "payments" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("payments")}
        >
          Payment ledger ({payments.length})
        </button>
      </div>

      {loading ? (
        <div className={styles.empty}>Loading…</div>
      ) : tab === "bookings" ? (
        <>
          {canManageBookings ? (
            <div className={styles.card}>
              <div className={styles.cardTitle}>Verify boarding pass / ride code</div>
              <form onSubmit={onVerifyCode} className={styles.toolbar}>
                <input
                  className={`${styles.input} ${styles.toolbarGrow} ${styles.mono}`}
                  placeholder="Enter RIDE-..., BKG-..., or paste QR payload (KECAS|...)"
                  value={verifyCodeInput}
                  onChange={(e) => setVerifyCodeInput(e.target.value)}
                  required
                />
                <label className={styles.label} style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                  <input
                    type="checkbox"
                    checked={markBoarded}
                    onChange={(e) => setMarkBoarded(e.target.checked)}
                  />
                  Mark boarded
                </label>
                <button type="submit" className={styles.btnPrimary}>
                  Verify code
                </button>
              </form>
              {verifyResult ? (
                <div
                  className={`${styles.alert} ${verifyResult.valid ? styles.alertOk : styles.alertError}`}
                  role="status"
                >
                  <strong>{verifyResult.valid ? "Valid boarding pass" : "Not boardable"}</strong> —{" "}
                  {verifyResult.passengerName} ({verifyResult.partySize} seat
                  {verifyResult.partySize === 1 ? "" : "s"}) · {verifyResult.bookingCode} /{" "}
                  {verifyResult.rideCode ?? "—"} · Trip {verifyResult.tripCode} ({verifyResult.routeCode}) · Status:{" "}
                  <strong>{verifyResult.status}</strong>
                  {verifyResult.boardedNow ? " · Boarded now" : ""}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className={styles.card}>
            {!canManageBookings ? (
              <div className={styles.empty}>Requires bookings:manage permission.</div>
            ) : (
              <>
                <div className={styles.toolbar}>
                  <input
                    className={`${styles.input} ${styles.toolbarGrow}`}
                    placeholder="Filter by booking or ride code…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Filter bookings"
                  />
                  <select
                    className={styles.select}
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setBookingPage(1);
                    }}
                    aria-label="Filter by booking status"
                  >
                    <option value="">All statuses</option>
                    <option value="REQUESTED">Requested</option>
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="CANCELLED">Cancelled</option>
                    <option value="NO_SHOW">No-show</option>
                  </select>
                </div>

                {filteredBookings.length === 0 ? (
                  <div className={styles.empty}>No matching bookings found.</div>
                ) : (
                  <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Code</th>
                          <th>Trip / Vehicle</th>
                          <th>Status</th>
                          <th>Ride code</th>
                          <th className={styles.num}>Seats</th>
                          <th className={styles.num}>Fare</th>
                          <th>Created</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredBookings.map((b) => (
                          <tr key={b.id}>
                            <td className={styles.mono}>{b.bookingCode}</td>
                            <td className={styles.mono}>
                              {b.tripCode ?? "—"}
                              {b.vehicleCode ? ` · ${b.vehicleCode}` : ""}
                            </td>
                            <td>
                              <span className={styles.badge}>{b.status}</span>
                            </td>
                            <td className={styles.mono}>{b.rideCode ?? "—"}</td>
                            <td className={styles.num}>{b.partySize}</td>
                            <td className={styles.num}>
                              {b.farePerSeatKobo ? formatNaira(b.farePerSeatKobo * b.partySize) : "—"}
                            </td>
                            <td>{formatDateTime(b.createdAtUtc)}</td>
                            <td>
                              <div className={styles.btnRow}>
                                {b.status === "REQUESTED" ? (
                                  <>
                                    <button
                                      type="button"
                                      className={styles.btnSecondary}
                                      onClick={() => onBookingAction("confirm", b.id)}
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      className={styles.btnDanger}
                                      onClick={() => {
                                        setReasonModal({ action: "reject", booking: b });
                                        setReasonText("Rank capacity full");
                                      }}
                                    >
                                      Reject
                                    </button>
                                  </>
                                ) : null}
                                {b.status === "CONFIRMED" ? (
                                  <>
                                    <button
                                      type="button"
                                      className={styles.btnSecondary}
                                      onClick={() => onBookingAction("complete", b.id)}
                                    >
                                      Complete
                                    </button>
                                    <button
                                      type="button"
                                      className={styles.btnDanger}
                                      onClick={() => {
                                        setReasonModal({ action: "noshow", booking: b });
                                        setReasonText("Passenger did not board");
                                      }}
                                    >
                                      No-show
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

                <PaginationBar
                  page={bookingPage}
                  pageSize={PAGE_SIZE}
                  total={bookingTotal}
                  onPageChange={setBookingPage}
                />
              </>
            )}
          </div>

          {reasonModal ? (
            <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="reason-modal-title">
              <div className={styles.modalCard}>
                <div className={styles.cardTitle}>
                  <h2 id="reason-modal-title">
                    {reasonModal.action === "reject" ? "Reject booking" : "Mark passenger no-show"}
                  </h2>
                </div>
                <p className={styles.pageSub}>
                  Booking <span className={styles.mono}>{reasonModal.booking.bookingCode}</span>
                </p>
                <div className={styles.chipRow}>
                  {(reasonModal.action === "reject"
                    ? ["Rank capacity full", "Vehicle unavailable", "Trip departed"]
                    : ["Passenger did not board", "Arrived after departure"]
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={styles.chipBtn}
                      onClick={() => setReasonText(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <form onSubmit={onSubmitReason}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="booking-reason-input">
                      Reason
                    </label>
                    <input
                      id="booking-reason-input"
                      className={styles.input}
                      value={reasonText}
                      onChange={(e) => setReasonText(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.formActions}>
                    <button type="submit" className={styles.btnDanger}>
                      {reasonModal.action === "reject" ? "Confirm reject" : "Confirm no-show"}
                    </button>
                    <button
                      type="button"
                      className={styles.btnSecondary}
                      onClick={() => setReasonModal(null)}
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
          {canRecordPayments ? (
            <div className={styles.card}>
              <div className={styles.cardTitle}>Record payment (outside-system ledger)</div>
              <form onSubmit={onRecordPayment}>
                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label}>Booking ID (optional)</label>
                    <input
                      className={`${styles.input} ${styles.mono}`}
                      placeholder="Booking UUID"
                      value={bookingId}
                      onChange={(e) => setBookingId(e.target.value)}
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Amount (₦)</label>
                    <input
                      type="number"
                      min={1}
                      className={styles.input}
                      value={amountNaira}
                      onChange={(e) => setAmountNaira(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Method</label>
                    <select
                      className={styles.select}
                      value={method}
                      onChange={(e) =>
                        setMethod(e.target.value as "CASH" | "TRANSFER" | "POS")
                      }
                    >
                      <option value="CASH">Cash</option>
                      <option value="TRANSFER">Transfer</option>
                      <option value="POS">POS</option>
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Reference</label>
                    <input
                      className={styles.input}
                      placeholder="Receipt / transfer ref"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                    />
                  </div>
                </div>
                <div className={styles.formActions}>
                  <button type="submit" className={styles.btnPrimary}>
                    Record payment
                  </button>
                </div>
              </form>
            </div>
          ) : null}

          <div className={styles.card}>
            <div className={styles.cardTitle}>Recorded payments</div>
            {payments.length === 0 ? (
              <div className={styles.empty}>No payments recorded yet.</div>
            ) : (
              <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Method</th>
                      <th>Status</th>
                      <th>Reference</th>
                      <th className={styles.num}>Amount</th>
                      <th>Recorded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td>{p.method}</td>
                        <td>
                          <span className={styles.badge}>{p.status}</span>
                        </td>
                        <td className={styles.mono}>{p.reference ?? "—"}</td>
                        <td className={styles.num}>{formatNaira(p.amountKobo)}</td>
                        <td>{formatDateTime(p.recordedAtUtc)}</td>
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
