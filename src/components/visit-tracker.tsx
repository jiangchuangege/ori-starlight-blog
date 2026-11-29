"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

export function VisitTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || sessionStorage.getItem("ori-cookie-choice") === "essential") return;
    const key = `ori-visit-${pathname}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    fetch("/api/v1/stats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: pathname.slice(0, 255) }), keepalive: true }).catch(() => undefined);
  }, [pathname]);
  return null;
}
