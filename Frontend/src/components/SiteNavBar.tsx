"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Home,
  LayoutDashboard,
  LogIn,
  MapPin,
  ShieldCheck,
  Ticket,
} from "lucide-react";
import { NavBar, type NavItem } from "@/components/ui/tubelight-navbar";
import navStyles from "@/components/ui/tubelight-navbar.module.css";
import { useAuthSession } from "@/components/useAuthSession";

const HOME_SECTIONS: ReadonlyArray<{ id: string; name: string }> = [
  { id: "fares", name: "Fares" },
  { id: "explore", name: "Map" },
  { id: "verify", name: "Verify" },
  { id: "notices", name: "Notices" },
];

export function SiteNavBar() {
  const pathname = usePathname();
  const { user, dashboardHref } = useAuthSession();
  const [activeSection, setActiveSection] = useState<string>("Home");
  const clickLockUntilRef = useRef(0);

  // Staff / passenger workspace pages render their own AppShell navigation.
  const hideOnWorkspace =
    pathname.startsWith("/app") || pathname === "/book" || pathname.startsWith("/book/");

  useEffect(() => {
    if (pathname !== "/" || hideOnWorkspace) return;

    const syncFromScroll = () => {
      if (Date.now() < clickLockUntilRef.current) return;

      if (window.scrollY < 100) {
        setActiveSection((prev) => (prev === "Home" ? prev : "Home"));
        return;
      }

      const activationLine = Math.min(window.innerHeight * 0.35, 280);
      let next = "Home";

      for (const section of HOME_SECTIONS) {
        const el = document.getElementById(section.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= activationLine) {
          next = section.name;
        }
      }

      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40) {
        const noticesEl = document.getElementById("notices");
        if (noticesEl && noticesEl.getBoundingClientRect().top < window.innerHeight) {
          next = "Notices";
        }
      }

      setActiveSection((prev) => (prev === next ? prev : next));
    };

    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        syncFromScroll();
      });
    };

    const initRaf = window.requestAnimationFrame(() => {
      const hash = window.location.hash;
      const matched = HOME_SECTIONS.find((s) => `#${s.id}` === hash);
      if (matched) {
        setActiveSection(matched.name);
      } else {
        syncFromScroll();
      }
    });

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      window.cancelAnimationFrame(initRaf);
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname, hideOnWorkspace]);

  const items = useMemo<NavItem[]>(() => {
    const base: NavItem[] = [
      { name: "Home", url: "/", icon: Home },
      { name: "Fares", url: "/#fares", icon: Ticket },
      { name: "Map", url: "/#explore", icon: MapPin },
      { name: "Verify", url: "/#verify", icon: ShieldCheck },
      { name: "Notices", url: "/notices", icon: Bell },
    ];

    if (user && dashboardHref) {
      base.push({ name: "Dashboard", url: dashboardHref, icon: LayoutDashboard });
    } else {
      base.push({ name: "Sign in", url: "/signin", icon: LogIn });
    }

    return base;
  }, [user, dashboardHref]);

  if (hideOnWorkspace) {
    return null;
  }

  let activeName: string | undefined;
  if (pathname === "/notices") {
    activeName = "Notices";
  } else if (pathname === "/signin" || pathname === "/signup") {
    activeName = "Sign in";
  } else if (pathname === "/") {
    activeName = activeSection;
  }

  const brand = (
    <Link href="/" className={navStyles.brandLink} aria-label="KeCaS home">
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <path d="M5 22V6h18" />
        <path d="M5 14h13v8" />
        <circle cx="5" cy="22" r="2.5" />
        <circle cx="23" cy="6" r="2.5" />
        <circle cx="18" cy="14" r="2.5" />
      </svg>
      <span>KeCaS</span>
    </Link>
  );

  return (
    <div
      onClick={(e) => {
        const anchor = (e.target as HTMLElement).closest("a");
        const href = anchor?.getAttribute("href");
        if (href === "/#fares") {
          clickLockUntilRef.current = Date.now() + 700;
          setActiveSection("Fares");
        } else if (href === "/#explore") {
          clickLockUntilRef.current = Date.now() + 700;
          setActiveSection("Map");
        } else if (href === "/#verify") {
          clickLockUntilRef.current = Date.now() + 700;
          setActiveSection("Verify");
        } else if (href === "/#notices") {
          clickLockUntilRef.current = Date.now() + 700;
          setActiveSection("Notices");
        } else if (href === "/") {
          clickLockUntilRef.current = Date.now() + 700;
          setActiveSection("Home");
        }
      }}
    >
      <NavBar items={items} brand={brand} activeName={activeName} />
    </div>
  );
}
