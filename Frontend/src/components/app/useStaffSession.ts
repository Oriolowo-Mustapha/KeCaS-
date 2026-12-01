"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getMe, type UserSession } from "@/lib/app-api";
import { dashboardPathFor, isStaffRole } from "@/lib/auth-validation";
import { staffNavigationFor } from "@/lib/staff-navigation";

export interface StaffGateOptions {
  allowPassenger?: boolean;
  requiredRoles?: readonly string[];
  requiredAnyPermissions?: readonly string[];
  allowRoles?: readonly string[];
}

export function useStaffSession(gate?: StaffGateOptions) {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);

  const allowPassenger = Boolean(gate?.allowPassenger);
  const requiredRolesKey = (gate?.requiredRoles ?? []).join(",");
  const requiredPermsKey = (gate?.requiredAnyPermissions ?? []).join(",");
  const allowRolesKey = (gate?.allowRoles ?? []).join(",");

  useEffect(() => {
    let active = true;
    const requiredRoles = requiredRolesKey ? requiredRolesKey.split(",") : [];
    const requiredPerms = requiredPermsKey ? requiredPermsKey.split(",") : [];
    const allowRoles = allowRolesKey ? allowRolesKey.split(",") : [];

    getMe().then((res) => {
      if (!active) return;
      if (!res.ok) {
        router.replace("/signin");
        return;
      }

      const sessionUser = res.data;
      const upperRoles = sessionUser.roles.map((r) => r.toUpperCase());

      if (!allowPassenger && !isStaffRole(sessionUser.roles)) {
        router.replace("/book");
        return;
      }

      if (
        requiredRoles.length > 0 &&
        !requiredRoles.some((r) => upperRoles.includes(r.toUpperCase()))
      ) {
        router.replace(dashboardPathFor(sessionUser.roles));
        return;
      }

      if (requiredPerms.length > 0) {
        const hasPerm = requiredPerms.some((p) => sessionUser.permissions.includes(p));
        const hasAllowedRole = allowRoles.some((r) => upperRoles.includes(r.toUpperCase()));
        if (!hasPerm && !hasAllowedRole) {
          router.replace(dashboardPathFor(sessionUser.roles));
          return;
        }
      }

      setUser(sessionUser);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [router, allowPassenger, requiredRolesKey, requiredPermsKey, allowRolesKey]);

  const nav =
    user && !isStaffRole(user.roles)
      ? [
          { href: "/book", label: "Passenger dashboard" },
          { href: "/routes", label: "Route board" },
          { href: "/app/account", label: "Account" },
        ]
      : staffNavigationFor(user?.permissions ?? [], user?.roles ?? []);

  return { user, loading, nav };
}
