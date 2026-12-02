"use client";

import { useEffect, useId, useRef, useState } from "react";
import { QrCodeSvg } from "@/components/QrCodeSvg";
import styles from "@/components/app/framed-sheet.module.css";
import { formatDateTime, formatNaira, type BookingItem, type MyPaymentItem } from "@/lib/app-api";
import { buildBoardingPassPayload } from "@/lib/qr-svg";
import { bookingStatusLabel } from "@/lib/booking-state";
import documentStyles from "./ride-document.module.css";

type RideDetails = Pick<BookingItem,
  "bookingCode" | "rideCode" | "partySize" | "status" | "tripCode" | "routeCode" |
  "vehicleCode" | "vehiclePlate" | "vehicleCategory" | "farePerSeatKobo" |
  "tripStartsAtUtc" | "boardingDeadlineUtc" | "driverName" | "tripIsLive"
>;

export type RideDocument =
  | { kind: "pass"; ride: RideDetails; driverFirstName?: string | null }
  | { kind: "receipt"; ride: RideDetails; payment: MyPaymentItem };

export function RideDocumentDialog({ document, onClose }: { document: RideDocument; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [copyMessage, setCopyMessage] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const { ride } = document;
  const isPass = document.kind === "pass";
  const rideCode = isPass ? ride.rideCode : null;
  const title = isPass ? "Boarding pass" : "Payment receipt";
  const vehicle = [ride.vehicleCode, ride.vehiclePlate].filter(Boolean).join(" · ");
  const details: [string, string | number | null | undefined][] = [
    ["Booking", ride.bookingCode],
    ["Booking status", isPass ? bookingStatusLabel(ride.status, ride.tripIsLive) : null],
    ["Driver", ride.driverName ?? (isPass ? document.driverFirstName : null)],
    ["Seats", ride.partySize],
    ["Vehicle", vehicle || null],
    ["Vehicle type", ride.vehicleCategory],
    ["Trip", ride.tripCode],
    ["Route", ride.routeCode],
  ];

  if (isPass) {
    details.push(
      ["Departure", ride.tripStartsAtUtc ? formatDateTime(ride.tripStartsAtUtc) : null],
      ["Board by", ride.boardingDeadlineUtc ? formatDateTime(ride.boardingDeadlineUtc) : null],
      ["Fare", ride.farePerSeatKobo === null ? null : formatNaira(ride.farePerSeatKobo * ride.partySize)],
    );
  } else {
    details.push(
      ["Ride code", ride.rideCode],
      ["Payment status", document.payment.status === "SUCCESSFUL" ? "Paid" : document.payment.status],
      ["Payment reference", document.payment.reference],
      ["Payment method", document.payment.method],
      ["Recorded", formatDateTime(document.payment.recordedAtUtc)],
    );
  }

  async function copyRideCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopyMessage("Ride code copied.");
    } catch {
      setCopyMessage("Could not copy. You can select the ride code above.");
    }
  }

  return (
    <dialog ref={dialogRef} className={documentStyles.dialog} aria-labelledby={titleId} onClose={onClose}>
      <header className={documentStyles.header}>
        <h1 id={titleId}>{title}</h1>
        <form method="dialog">
          <button type="submit" className={styles.btnSecondary}>Close</button>
        </form>
      </header>
      {isPass ? (
        <div className={documentStyles.passSummary}>
          {rideCode ? (
            <div className={styles.boardingPassQr}>
              <QrCodeSvg
                value={buildBoardingPassPayload(ride.bookingCode, rideCode)}
                size={160}
                label={`QR boarding pass for ${ride.bookingCode}`}
              />
            </div>
          ) : null}
          <div>
            <p className={styles.rideCodeBig}>{rideCode}</p>
            <p>Show this pass to your driver or rank operator when you board.</p>
          </div>
        </div>
      ) : (
        <p className={styles.rideCodeBig}>{formatNaira(document.payment.amountKobo)}</p>
      )}
      <dl className={documentStyles.details}>
        {details.map(([label, value]) => value == null || value === "" ? null : (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className={documentStyles.actions}>
        <div className={styles.btnRow}>
          {rideCode ? (
            <button type="button" className={styles.btnSecondary} onClick={() => void copyRideCode(rideCode)}>
              Copy ride code
            </button>
          ) : null}
          <button type="button" className={styles.btnPrimary} onClick={() => window.print()}>
            {isPass ? "Print pass" : "Print receipt"}
          </button>
        </div>
        {rideCode ? <p role="status">{copyMessage}</p> : null}
      </div>
    </dialog>
  );
}
