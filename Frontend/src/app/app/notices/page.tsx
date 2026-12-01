"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app/AppShell";
import { useStaffSession } from "@/components/app/useStaffSession";
import styles from "@/components/app/framed-sheet.module.css";
import { staffCapabilities } from "@/lib/staff-access";
import {
  createNotice,
  expireNotice,
  formatDateTime,
  listFeedback,
  listNoticesAdmin,
  publishNotice,
  reviewFeedback,
  type FeedbackItem,
  type NoticeAdminItem,
} from "@/lib/app-api";

export default function NoticesFeedbackPage() {
  const { user, loading, nav } = useStaffSession({
    requiredAnyPermissions: ["trips:manage", "bookings:manage"],
  });
  const [tab, setTab] = useState<"notices" | "feedback">("notices");
  const [notices, setNotices] = useState<NoticeAdminItem[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("SERVICE");
  const [audience, setAudience] = useState("EVERYONE");

  const access = staffCapabilities(user?.permissions ?? []);
  const canManageNotices = access.canManageNotices;
  const canTriageFeedback = access.canManageBookings;

  async function refresh() {
    if (!user) return;
    if (canManageNotices) {
      const n = await listNoticesAdmin(1, 30);
      if (n.ok) setNotices(n.data.items);
    }
    if (canTriageFeedback) {
      const f = await listFeedback(1, 30);
      if (f.ok) setFeedback(f.data.items);
    }
  }

  useEffect(() => {
    if (!user) return;
    let active = true;
    if (canManageNotices) {
      listNoticesAdmin(1, 30).then((n) => {
        if (active && n.ok) setNotices(n.data.items);
      });
    }
    if (canTriageFeedback) {
      listFeedback(1, 30).then((f) => {
        if (active && f.ok) setFeedback(f.data.items);
      });
    }
    return () => {
      active = false;
    };
  }, [user, canManageNotices, canTriageFeedback]);

  async function onCreateNotice(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await createNotice({
      title: title.trim(),
      body: body.trim(),
      audience,
      category,
      publishAtUtc: new Date().toISOString(),
    });
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "Notice draft created." });
    setTitle("");
    setBody("");
    refresh();
  }

  async function onNoticeAction(action: "publish" | "expire", id: string) {
    setMsg(null);
    const res = action === "publish" ? await publishNotice(id) : await expireNotice(id);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Notice ${action}ed.` });
    refresh();
  }

  async function onReviewFeedback(id: string, target: "REVIEWED" | "RESOLVED") {
    setMsg(null);
    const res = await reviewFeedback(id, target);
    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: `Feedback marked ${target}.` });
    refresh();
  }

  return (
    <AppShell scopeLabel="Notices & feedback" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Notices &amp; feedback</h1>
          <p className={styles.pageSub}>
            Publish service notices to the public board and triage passenger feedback.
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
          className={`${styles.tabBtn} ${tab === "notices" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("notices")}
        >
          Notices ({notices.length})
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === "feedback" ? styles.tabBtnActive : ""}`}
          onClick={() => setTab("feedback")}
        >
          Feedback ({feedback.length})
        </button>
      </div>

      {loading ? (
        <div className={styles.empty}>Loading…</div>
      ) : tab === "notices" ? (
        <>
          {canManageNotices ? (
            <div className={styles.card}>
              <div className={styles.cardTitle}>Draft a service notice</div>
              <form onSubmit={onCreateNotice}>
                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label className={styles.label}>Title</label>
                    <input
                      className={styles.input}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Category</label>
                    <select
                      className={styles.select}
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      <option value="SERVICE">Service</option>
                      <option value="ROUTE">Route</option>
                      <option value="SCHEDULE">Schedule</option>
                      <option value="GENERAL">General</option>
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Audience</label>
                    <select
                      className={styles.select}
                      value={audience}
                      onChange={(e) => setAudience(e.target.value)}
                    >
                      <option value="EVERYONE">Everyone</option>
                      <option value="PASSENGERS">Passengers</option>
                      <option value="DRIVERS">Drivers</option>
                      <option value="STAFF">Staff</option>
                    </select>
                  </div>
                  <div className={`${styles.field} ${styles.fieldFull}`}>
                    <label className={styles.label}>Body</label>
                    <textarea
                      className={styles.textarea}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className={styles.formActions}>
                  <button type="submit" className={styles.btnPrimary}>
                    Create draft
                  </button>
                </div>
              </form>
            </div>
          ) : null}

          <div className={styles.card}>
            {notices.length === 0 ? (
              <div className={styles.empty}>No notices yet.</div>
            ) : (
              <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Audience</th>
                      <th>Status</th>
                      <th>Publish at</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {notices.map((n) => (
                      <tr key={n.id}>
                        <td>{n.title}</td>
                        <td>{n.category}</td>
                        <td>{n.audience}</td>
                        <td>
                          <span className={styles.badge}>{n.status}</span>
                        </td>
                        <td>{formatDateTime(n.publishAtUtc)}</td>
                        <td>
                          <div className={styles.btnRow}>
                            {n.status === "DRAFT" ? (
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                onClick={() => onNoticeAction("publish", n.id)}
                              >
                                Publish
                              </button>
                            ) : null}
                            {n.status === "PUBLISHED" ? (
                              <button
                                type="button"
                                className={styles.btnDanger}
                                onClick={() => onNoticeAction("expire", n.id)}
                              >
                                Expire
                              </button>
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
        <div className={styles.card}>
          {feedback.length === 0 ? (
            <div className={styles.empty}>No feedback items.</div>
          ) : (
            <div className={styles.tableWrap} role="region" aria-label="Scrollable data table" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Kind</th>
                    <th>Message</th>
                    <th className={styles.num}>Rating</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {feedback.map((f) => (
                    <tr key={f.id}>
                      <td>{f.kind}</td>
                      <td>{f.message}</td>
                      <td className={styles.num}>{f.rating ?? "—"}</td>
                      <td>
                        <span className={styles.badge}>{f.status}</span>
                      </td>
                      <td>{formatDateTime(f.createdAtUtc)}</td>
                      <td>
                        <div className={styles.btnRow}>
                          {f.status === "NEW" ? (
                            <button
                              type="button"
                              className={styles.btnSecondary}
                              onClick={() => onReviewFeedback(f.id, "REVIEWED")}
                            >
                              Mark reviewed
                            </button>
                          ) : null}
                          {f.status !== "RESOLVED" ? (
                            <button
                              type="button"
                              className={styles.btnSecondary}
                              onClick={() => onReviewFeedback(f.id, "RESOLVED")}
                            >
                              Resolve
                            </button>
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
      )}
    </AppShell>
  );
}
