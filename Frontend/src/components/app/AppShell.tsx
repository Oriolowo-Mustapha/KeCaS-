"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  BarChart3,
  Bell,
  Car,
  Compass,
  Home,
  LayoutDashboard,
  MoreHorizontal,
  Ticket,
  Truck,
  User,
  type LucideIcon,
} from "lucide-react";
import { logout, type UserSession } from "@/lib/app-api";
import styles from "./framed-sheet.module.css";

function iconForHref(href: string): LucideIcon {
  if (href === "/app") return LayoutDashboard;
  if (href.startsWith("/app/driver")) return Car;
  if (href.startsWith("/app/dispatch")) return Compass;
  if (href.startsWith("/app/bookings") || href.startsWith("/book")) return Ticket;
  if (href.startsWith("/app/fleet")) return Truck;
  if (href.startsWith("/app/notices")) return Bell;
  if (href.startsWith("/app/reports")) return BarChart3;
  if (href.startsWith("/app/account")) return User;
  return Home;
}

export interface NavItem {
  href: string;
  label: string;
  badge?: string;
}

interface Props {
  scopeLabel: string;
  nav: NavItem[];
  user: UserSession | null;
  children: ReactNode;
}

export function AppShell({ scopeLabel, nav, user, children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navigationRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (menuOpen) navigationRef.current?.querySelector<HTMLAnchorElement>("a")?.focus();
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  }

  function onShellKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && menuOpen) closeMenu();
  }

  async function onSignOut() {
    await logout();
    router.push("/signin");
  }

  return (
    <div className={styles.frame} onKeyDown={onShellKeyDown}>
      <aside className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ""}`}>
        <div>
          <Link className={styles.brandRow} href="/" aria-label="KeCaS public route board">
            <svg className={styles.monogram} viewBox="0 0 28 28" aria-hidden="true">
              <path d="M5 22V6h18" />
              <path d="M5 14h13v8" />
              <circle cx="5" cy="22" r="2.5" />
              <circle cx="23" cy="6" r="2.5" />
              <circle cx="18" cy="14" r="2.5" />
            </svg>
            <span className={styles.brandText}>
              <span className={styles.brandName}>KeCaS</span>
              <span className={styles.brandScope}>{scopeLabel}</span>
            </span>
          </Link>

          <nav
            className={styles.navList}
            id="staff-navigation"
            aria-label="Primary navigation"
            ref={navigationRef}
          >
            {nav.map((item) => {
              const active =
                item.href === "/app"
                  ? pathname === "/app"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${styles.navLink} ${active ? styles.navLinkActive : ""}`}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {active ? (
                    <motion.span
                      layoutId="app-nav-lamp"
                      className={styles.navLamp}
                      transition={{ type: "spring", stiffness: 320, damping: 30 }}
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>{item.label}</span>
                  {item.badge ? <span className={styles.mono}>{item.badge}</span> : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className={styles.sidebarFoot}>
          {user ? (
            <div className={styles.userCard}>
              <div className={styles.userName}>{user.fullName}</div>
              <div className={styles.userRole}>{user.roles.join(" · ")}</div>
            </div>
          ) : null}
          <div className={styles.footActions}>
            <Link href="/" className={styles.footBtn} onClick={() => setMenuOpen(false)}>
              Public board
            </Link>
            {user ? (
              <button type="button" className={styles.footBtn} onClick={onSignOut}>
                Sign out
              </button>
            ) : (
              <Link href="/signin" className={styles.footBtn} onClick={() => setMenuOpen(false)}>
                Sign in
              </Link>
            )}
          </div>
        </div>
      </aside>

      {menuOpen ? (
        <button
          className={styles.menuBackdrop}
          type="button"
          aria-label="Close navigation"
          onClick={closeMenu}
        />
      ) : null}

      <header className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <button
            type="button"
            ref={menuButtonRef}
            className={styles.menuBtn}
            aria-controls="staff-navigation"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {menuOpen ? (
                <path d="m5 5 10 10M15 5 5 15" />
              ) : (
                <path d="M3 5h14M3 10h14M3 15h14" />
              )}
            </svg>
            <span>{menuOpen ? "Close" : "Menu"}</span>
          </button>
          <span className={styles.scopeCrumb}>FUNAAB Campus Transport / {scopeLabel}</span>
        </div>
        <div className={styles.topbarRight}>
          {user ? (
            <Link href="/app/account" className={styles.btnSecondary}>
              Account
            </Link>
          ) : (
            <Link href="/signin" className={styles.btnSecondary}>
              Sign in
            </Link>
          )}
        </div>
      </header>

      <main className={styles.sheet}>{children}</main>

      <nav className={styles.bottomNav} aria-label="Mobile quick navigation">
        {nav.slice(0, 4).map((item) => {
          const active =
            item.href === "/app"
              ? pathname === "/app"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = iconForHref(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.bottomNavItem} ${active ? styles.bottomNavItemActive : ""}`}
              aria-current={active ? "page" : undefined}
            >
              {active ? (
                <motion.span
                  layoutId="app-mobile-lamp"
                  className={styles.bottomNavLamp}
                  transition={{ type: "spring", stiffness: 320, damping: 30 }}
                  aria-hidden="true"
                >
                  <span className={styles.bottomNavBar}>
                    <span className={styles.bottomNavGlow} />
                  </span>
                </motion.span>
              ) : null}
              <Icon size={17} strokeWidth={2.2} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        {nav.length > 4 ? (
          <button
            type="button"
            className={`${styles.bottomNavItem} ${menuOpen ? styles.bottomNavItemActive : ""}`}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreHorizontal size={17} strokeWidth={2.2} aria-hidden="true" />
            <span>More</span>
          </button>
        ) : null}
      </nav>
    </div>
  );
}
