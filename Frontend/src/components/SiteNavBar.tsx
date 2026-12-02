"use client";

import { useMemo, useState } from "react";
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

export function SiteNavBar() {
  const pathname = usePathname();
  const { user, dashboardHref } = useAuthSession();
  const [hashOverride, setHashOverride] = useState<string | null>(null);

  // Staff / passenger workspace pages render their own AppShell navigation.
  const hideOnWorkspace =
    pathname.startsWith("/app") || pathname === "/book" || pathname.startsWith("/book/");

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
    activeName = hashOverride ?? "Home";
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
        if (href === "/#fares") setHashOverride("Fares");
        else if (href === "/#explore") setHashOverride("Map");
        else if (href === "/#verify") setHashOverride("Verify");
        else if (href === "/") setHashOverride("Home");
        else setHashOverride(null);
      }}
    >
      <NavBar items={items} brand={brand} activeName={activeName} />
    </div>
  );
}
