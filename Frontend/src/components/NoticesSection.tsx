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

const PREVIEW_LIMIT = 3;

interface Props {
  notices: Notice[] | null;
  preview?: boolean;
}

export function NoticesSection({ notices, preview = false }: Props) {
  const sorted = [...(notices ?? [])].sort(
    (a, b) => Date.parse(b.publishAtUtc) - Date.parse(a.publishAtUtc),
  );
  const currentNotices = preview ? sorted.slice(0, PREVIEW_LIMIT) : sorted;
  const Heading = preview ? "h2" : "h1";
  const NoticeHeading = preview ? "h3" : "h2";

  return (
    <section className={preview ? styles.section : `${styles.section} ${styles.fullPage}`} id="notices" aria-labelledby="notices-title">
      <header className={styles.sectionHead}>
        <div>
          <Heading className={styles.title} id="notices-title">
            Service notices
          </Heading>
          <p className={styles.intro}>
            Updates that affect campus routes, schedules, and rank operations
          </p>
        </div>
        <Link className={styles.boardLink} href={preview ? "/notices" : "/routes"}>
          {preview ? "View all service notices" : "Back to route board"}
        </Link>
      </header>

      {notices === null || currentNotices.length === 0 ? (
        <div className={styles.statusBoard} role="status">
          <div className={styles.statusCopy}>
            <span className={styles.statusTag}>
              <span className={styles.statusDot} aria-hidden="true" />
              <span>Union Dispatch Desk</span>
            </span>
            <NoticeHeading className={styles.statusTitle}>
              {notices === null
                ? "Service notices are offline right now"
                : "No active service notices posted"}
            </NoticeHeading>
            <p>
              {notices === null
                ? "Check the route board or ask at the main campus rank while the live feed reconnects."
                : "Check back for updates from the union office."}
            </p>
          </div>
          <div className={styles.statusActions}>
            <Link href="/routes" className={styles.statusActionPrimary}>
              View route board
            </Link>
            <Link href="/book" className={styles.statusActionSecondary}>
              Passenger desk
            </Link>
          </div>
        </div>
      ) : (
        <ol className={styles.noticeList} role="list">
          {currentNotices.map((notice) => {
            const urgent = notice.category === "SERVICE" || notice.category === "ROUTE";
            return (
              <li className={styles.notice} key={notice.id}>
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
                <NoticeHeading className={styles.noticeTitle}>{notice.title}</NoticeHeading>
                <p className={styles.noticeBody}>{notice.body}</p>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
