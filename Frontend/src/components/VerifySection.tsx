"use client";

import Image from "next/image";
import { useState } from "react";
import { SplitFlapText } from "@/components/SplitFlapText";
import { verifyVehicle, type VerifyOutcome } from "@/lib/client-api";
import styles from "./verify.module.css";

const CATEGORIES = [
  { id: "KEKE", label: "Keke", fact: "Vehicle capacity: 4 seats." },
  { id: "CAB", label: "Cab", fact: "Vehicle capacity: 4 seats." },
  { id: "SHUTTLE", label: "Shuttle", fact: "Vehicle capacity: 8 seats (2 front + 3 + 3)." },
] as const;

const TEST_PLATES = ["KK001FN", "CB001FN", "SH001FN"] as const;

const REGISTRY_FIELDS = [
  "Vehicle code and class",
  "Registered campus operator",
  "Active roster driver first name",
  "Licence number stays private",
] as const;

function outcomeView(outcome: VerifyOutcome) {
  switch (outcome.kind) {
    case "found":
      return (
        <div className={styles.result} data-motion="feedback" data-ui>
          <div className={styles.resultHead}>
            <SplitFlapText
              text={outcome.vehicle.plateNumber}
              size="md"
              tone="sand"
              ariaLabel={`Verified plate ${outcome.vehicle.plateNumber}`}
            />
            <span className={styles.matchPill}>Registry match</span>
          </div>
          <dl className={styles.meta}>
            <dt className={styles.metaLabel}>Vehicle</dt>
            <dd>
              {outcome.vehicle.category} · {outcome.vehicle.vehicleCode}
            </dd>
            <dt className={styles.metaLabel}>Operator</dt>
            <dd>{outcome.vehicle.operatorName}</dd>
            <dt className={styles.metaLabel}>Driver</dt>
            <dd className={styles.driverName}>
              {outcome.vehicle.driverFirstName ?? "On the day's roster"}
            </dd>
          </dl>
        </div>
      );
    case "limited":
      return (
        <div className={`${styles.result} ${styles.resultWarn}`} data-motion="feedback" role="status">
          <p className={styles.driverName}>{outcome.message}</p>
        </div>
      );
    default:
      return (
        <div className={`${styles.result} ${styles.resultWarn}`} data-motion="feedback" role="status">
          <p>{outcome.message}</p>
        </div>
      );
  }
}

export function VerifySection() {
  const [plate, setPlate] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]["id"]>("KEKE");
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<VerifyOutcome | null>(null);

  async function runVerify(value: string) {
    const trimmed = value.trim().toUpperCase();
    if (trimmed.length < 4 || pending) return;

    setPending(true);
    setOutcome(null);
    const result = await verifyVehicle(trimmed);
    setOutcome(result);
    setPending(false);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runVerify(plate);
  }

  return (
    <section className={styles.section} id="verify" aria-labelledby="verify-title">
      <header className={styles.sectionHead}>
        <div>
          <h2 className={styles.title} id="verify-title">
            Check before you board
          </h2>
          <p className={styles.description}>
            Match the plate to the KeCaS vehicle registry. Licence numbers and
            driver contact details are not shown.
          </p>
        </div>
        <div className={styles.categories} role="group" aria-label="Vehicle classes">
          {CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={category === item.id}
              className={`${styles.categoryButton} ${
                category === item.id ? styles.categoryActive : ""
              }`}
              onClick={() => setCategory(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className={styles.verifyGrid}>
        <figure className={styles.plateWrap}>
          <div className={styles.plateImageBox}>
            <Image
              className={styles.platePhoto}
              src="/assets/keke-the-nigerian-super-transport-vehicle-02.jpg"
              alt="A yellow keke tricycle with its vehicle plate visible"
              width={1920}
              height={2560}
              sizes="(max-width: 760px) 100vw, 42vw"
              loading="eager"
            />
          </div>
          <figcaption className={styles.photoCaption}>
            <span>FUNAAB Campus Fleet</span>
            <span className={styles.captionCode}>PUBLIC REGISTRY</span>
          </figcaption>
        </figure>

        <div className={styles.toolPanel}>
          <p className={styles.capacity}>
            {CATEGORIES.find((item) => item.id === category)?.fact}
          </p>

          <form className={styles.form} onSubmit={onSubmit}>
            <label className={styles.fieldLabel} htmlFor="plate">
              Plate number
            </label>
            <div className={styles.fieldRow}>
              <input
                id="plate"
                className={styles.field}
                value={plate}
                onChange={(event) => setPlate(event.target.value.toUpperCase())}
                placeholder="Enter the plate"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                maxLength={12}
                required
                minLength={4}
              />
              <button
                className={`button ${styles.submit}`}
                type="submit"
                disabled={pending}
              >
                {pending ? "Checking…" : "Check plate"}
              </button>
            </div>
          </form>

          <div className={styles.testPlates}>
            <span className={styles.testPlateLabel}>Try a test plate</span>
            <div className={styles.testPlateButtons}>
              {TEST_PLATES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  className={styles.sampleBtn}
                  disabled={pending}
                  onClick={() => {
                    setPlate(sample);
                    void runVerify(sample);
                  }}
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.outcome} aria-live="polite">
            {outcome !== null ? outcomeView(outcome) : null}
          </div>

          <div className={styles.checklistBlock}>
            <span className={styles.checklistTitle}>What the registry confirms</span>
            <ul className={styles.checklist}>
              {REGISTRY_FIELDS.map((item) => (
                <li key={item}>
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M3.5 8.5l3 3 6-6.5" />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className={styles.rateNote}>
            Limited to 20 checks per hour per IP address.
          </p>
        </div>
      </div>
    </section>
  );
}
