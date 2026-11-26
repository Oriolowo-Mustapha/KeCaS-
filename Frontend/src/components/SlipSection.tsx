import styles from "./slip.module.css";

const STEPS = [
  {
    phase: "Before the ride",
    title: "Choose a posted route",
    detail: "Check the stop order and fare on the route board before heading out.",
  },
  {
    phase: "At the rank",
    title: "Request a seat",
    detail: "The rank confirms the request when the assigned vehicle has capacity.",
  },
  {
    phase: "When confirmed",
    title: "Board and ride",
    detail: "Keep the issued ride code with your booking until the trip completes.",
  },
] as const;

export function SlipSection() {
  return (
    <section className={styles.section} id="how" aria-labelledby="how-title">
      <header className={styles.head}>
        <h2 className={styles.title} id="how-title">
          From route board to ride
        </h2>
        <p className={styles.desc}>
          A seat request links the route you choose to the trip the rank
          confirms — three checkpoints, one traceable record.
        </p>
      </header>

      <ol className={styles.corridor}>
        {STEPS.map((step, index) => (
          <li className={styles.station} key={step.phase}>
            <div className={styles.trackRow} aria-hidden="true">
              <span className={styles.stationNode}>0{index + 1}</span>
              <span className={styles.trackLine} />
            </div>
            <div className={styles.stationCard}>
              <span className={styles.phase}>{step.phase}</span>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepDetail}>{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
