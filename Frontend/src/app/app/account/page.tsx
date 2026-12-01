"use client";

import { useState, type FormEvent } from "react";
import { AppShell } from "@/components/app/AppShell";
import { useStaffSession } from "@/components/app/useStaffSession";
import styles from "@/components/app/framed-sheet.module.css";
import { changePassword } from "@/lib/app-api";

export default function AccountPage() {
  const { user, loading, nav } = useStaffSession({ allowPassenger: true });
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onChangePassword(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    const res = await changePassword(currentPassword, newPassword);
    setBusy(false);

    if (!res.ok) {
      setMsg({ kind: "err", text: res.message });
      return;
    }
    setMsg({ kind: "ok", text: "Password updated." });
    setCurrentPassword("");
    setNewPassword("");
  }

  return (
    <AppShell scopeLabel="Account" nav={nav} user={user}>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Account &amp; session</h1>
          <p className={styles.pageSub}>
            Signed-in identity, role permissions and password rotation.
          </p>
        </div>
      </div>

      {loading ? (
        <div className={styles.empty}>Loading…</div>
      ) : (
        <div className={styles.splitGrid}>
          <div className={styles.card}>
            <div className={styles.cardTitle}>Change password</div>
            {msg ? (
              <div
                className={`${styles.alert} ${msg.kind === "ok" ? styles.alertOk : styles.alertError}`}
              >
                {msg.text}
              </div>
            ) : null}
            <form onSubmit={onChangePassword}>
              <div className={styles.formGrid}>
                <div className={`${styles.field} ${styles.fieldFull}`}>
                  <label className={styles.label} htmlFor="pw-current">
                    Current password
                  </label>
                  <input
                    id="pw-current"
                    type="password"
                    className={styles.input}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                </div>
                <div className={`${styles.field} ${styles.fieldFull}`}>
                  <label className={styles.label} htmlFor="pw-new">
                    New password
                  </label>
                  <input
                    id="pw-new"
                    type="password"
                    className={styles.input}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                  />
                </div>
              </div>
              <div className={styles.formActions}>
                <button type="submit" className={styles.btnPrimary} disabled={busy}>
                  {busy ? "Updating…" : "Update password"}
                </button>
              </div>
            </form>
          </div>

          <aside>
            <div className={styles.card}>
              <div className={styles.cardTitle}>Session permissions</div>
              <p className={`${styles.pageSub} ${styles.formIntro}`}>
                {user?.email} · {user?.roles.join(", ")}
              </p>
              <div className={styles.btnRow}>
                {user?.permissions.map((p) => (
                  <span key={p} className={`${styles.badge} ${styles.mono}`}>
                    {p}
                  </span>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
