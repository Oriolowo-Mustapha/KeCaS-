"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getMe, type UserSession } from "@/lib/app-api";
import { staffNavigationFor } from "@/lib/staff-navigation";

export function useStaffSession() {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getMe().then((res) => {
      if (!active) return;
      if (!res.ok) {
        router.replace("/signin");
        return;
      }
      setUser(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [router]);

  const nav = staffNavigationFor(user?.permissions ?? [], user?.roles ?? []);

  return { user, loading, nav };
}
