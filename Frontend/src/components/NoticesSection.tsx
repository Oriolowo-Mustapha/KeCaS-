import Link from "next/link";
import type { Notice } from "@/lib/schemas";
import styles from "./notices.module.css";

const CATEGORY_LABEL: Record<Notice["category"], string> = {
  GENERAL: "General",
  SERVICE: "Service",
  SCHEDULE: "Schedule",
  ROUTE: "Route",
};

const dayFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function NoticesSection({ notices }: { notices: Notice[] | null }) {
  const currentNotices =
    notices === null
      ? []
      : [...notices]
          .sort(
            (a, b) =>
              new Date(b.publishAtUtc).getTime() -
              new Date(a.publishAtUtc).getTime(),
          )
          .slice(0, 5);

  return (
    <section className={styles.section} id="notices" aria-labelledby="notices-title">
      <header className={styles.sectionHead}>
        <div>
          <h2 className={styles.title} id="notices-title">
            Service notices
          </h2>
          <p className={styles.intro}>
            Updates that affect campus routes, schedules, and rank operations
          </p>
        </div>
        <a className={styles.boardLink} href="#routes">
          Return to route board
        </a>
      </header>

      {notices === null || currentNotices.length === 0 ? (
        <div className={styles.statusBoard} role="status">
          <div className={styles.statusCopy}>
            <span className={styles.statusTag}>
              <span className={styles.statusDot} aria-hidden="true" />
              <span>Union Dispatch Desk</span>
            </span>
            <h3>
              {notices === null
                ? "Service notices are offline right now"
                : "No active service notices posted"}
            </h3>
            <p>
              {notices === null
                ? "Check the route board above or ask at the main campus rank while the live feed reconnects."
                : "All campus keke, cab, and shuttle routes are running without active disruptions."}
            </p>
          </div>
          <div className={styles.statusActions}>
            <a href="#routes" className={styles.statusActionPrimary}>
              View route board
            </a>
            <Link href="/book" className={styles.statusActionSecondary}>
              Passenger desk
            </Link>
          </div>
        </div>
      ) : (
        <div className={styles.noticeList}>
          {currentNotices.map((notice) => {
            const urgent = notice.category === "SERVICE" || notice.category === "ROUTE";
            return (
              <article className={styles.notice} key={notice.id}>
                <div className={styles.noticeMeta}>
                  <span
                    className={`${styles.category} ${
                      urgent ? styles.categoryPriority : ""
                    }`}
                  >
                    {CATEGORY_LABEL[notice.category]}
                  </span>
                  <time className={styles.noticeDate} dateTime={notice.publishAtUtc}>
                    {dayFormat.format(new Date(notice.publishAtUtc))}
                  </time>
                </div>
                <h3 className={styles.noticeTitle}>{notice.title}</h3>
                <p className={styles.noticeBody}>{notice.body}</p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
