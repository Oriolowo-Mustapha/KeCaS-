"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app/AppShell";
import { useStaffSession } from "@/components/app/useStaffSession";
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
  type BookingItem,
  type PaymentItem,
} from "@/lib/app-api";

export default function BookingsPaymentsPage() {
  const { user, loading, nav } = useStaffSession();
  const [tab, setTab] = useState<"bookings" | "payments">("bookings");
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Payment form
  const [bookingId, setBookingId] = useState("");
  const [amountNaira, setAmountNaira] = useState("120");
  const [method, setMethod] = useState<"CASH" | "TRANSFER" | "POS">("CASH");
  const [reference, setReference] = useState("");

  const canManageBookings = hasPermission(user, "bookings:manage");
  const canRecordPayments = hasPermission(user, "payments:record");

  async function refresh() {
    if (!user) return;
    if (canManageBookings) {
      const b = await listBookings(1, 30);
      if (b.ok) setBookings(b.data.items);
    }
    if (canRecordPayments) {
      const p = await listPayments(1, 30);
      if (p.ok) setPayments(p.data.items);
    }
  }

  useEffect(() => {
    if (!user) return;
    let active = true;
    if (canManageBookings) {
      listBookings(1, 30).then((b) => {
        if (active && b.ok) setBookings(b.data.items);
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
  }, [user, canManageBookings, canRecordPayments]);

  async function onBookingAction(
    action: "confirm" | "reject" | "complete" | "noshow",
    id: string,
  ) {
    setMsg(null);
    const res =
      action === "confirm"
        ? await confirmBooking(id)
        : action === "reject"
          ? await rejectBooking(id, "Rank capacity full")
          : action === "complete"
            ? await completeBooking(id)
            : await noShowBooking(id, "Passenger did not board");

    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Booking updated (${action}).` });
    refresh();
  }

  async function onRecordPayment(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const kobo = Math.round(Number(amountNaira) * 100);
    const res = await recordPayment({
      bookingId: bookingId.trim() || null,
      amountKobo: kobo,
      method,
      status: "RECORDED",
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
            Confirm or reject seat requests and record cash, transfer or POS fares.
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
        <div className={styles.card}>
          {!canManageBookings ? (
            <div className={styles.empty}>Requires bookings:manage permission.</div>
          ) : bookings.length === 0 ? (
            <div className={styles.empty}>No bookings yet.</div>
          ) : (
            <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Status</th>
                    <th>Ride code</th>
                    <th className={styles.num}>Seats</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className={styles.mono}>{b.bookingCode}</td>
                      <td>
                        <span className={styles.badge}>{b.status}</span>
                      </td>
                      <td className={styles.mono}>{b.rideCode ?? "—"}</td>
                      <td className={styles.num}>{b.partySize}</td>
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
                                onClick={() => onBookingAction("reject", b.id)}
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
                                onClick={() => onBookingAction("noshow", b.id)}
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
        </div>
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
