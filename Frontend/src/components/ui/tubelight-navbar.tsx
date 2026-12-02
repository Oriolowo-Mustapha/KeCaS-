"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./tubelight-navbar.module.css";

export interface NavItem {
  name: string;
  url: string;
  icon: LucideIcon;
}

export interface NavBarProps {
  items: NavItem[];
  brand?: React.ReactNode;
  className?: string;
  activeName?: string;
}

export function NavBar({ items, brand, className, activeName }: NavBarProps) {
  const [selectedTab, setSelectedTab] = useState(items[0]?.name ?? "");
  const activeTab = activeName ?? selectedTab;

  if (items.length === 0) return null;

  return (
    <nav className={cn(styles.wrapper, className)} aria-label="Primary navigation">
      <div className={styles.pill}>
        {brand ? (
          <>
            <div className={styles.brandSlot}>{brand}</div>
            <span className={styles.brandDivider} aria-hidden="true" />
          </>
        ) : null}
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.name;

          return (
            <Link
              key={item.name}
              href={item.url}
              onClick={() => setSelectedTab(item.name)}
              aria-current={isActive ? "page" : undefined}
              className={cn(styles.link, isActive && styles.linkActive)}
            >
              <span className={styles.labelDesktop}>{item.name}</span>
              <span className={styles.iconMobile} title={item.name} aria-label={item.name}>
                <Icon size={18} strokeWidth={2.4} aria-hidden="true" />
              </span>
              {isActive ? (
                <motion.div
                  layoutId="lamp"
                  className={styles.lampBackdrop}
                  initial={false}
                  transition={{
                    type: "spring",
                    stiffness: 320,
                    damping: 30,
                  }}
                >
                  <div className={styles.lampBar}>
                    <div className={styles.glowLg} />
                    <div className={styles.glowMd} />
                    <div className={styles.glowSm} />
                  </div>
                </motion.div>
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
