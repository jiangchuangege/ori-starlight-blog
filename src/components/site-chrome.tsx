"use client";

import { usePathname } from "next/navigation";
import { AnnouncementBar } from "./announcement-bar";
import { CookieConsent } from "./cookie-consent";
import { MusicPlayer } from "./music-player";
import { PWA } from "./pwa";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { SupportWidget } from "./support-widget";
import { VideoBackground } from "./video-background";
import { VisitTracker } from "./visit-tracker";
import { MaintenanceGate } from "./maintenance-gate";

type InitialSources = { video?: string; poster?: string; mobilePoster?: string };

export function SiteChrome({ children, initialSources }: { children: React.ReactNode; initialSources?: InitialSources }) {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return <>{children}<PWA /></>;
  return <>
    <a href="#main-content" className="fixed left-4 top-3 z-[100] -translate-y-20 rounded-lg bg-white px-4 py-2 text-sm text-slate-900 focus:translate-y-0">跳到主要内容</a>
    <VideoBackground initialSources={initialSources} />
    <AnnouncementBar />
    <SiteHeader />
    <main id="main-content" className="relative min-h-screen"><MaintenanceGate>{children}</MaintenanceGate></main>
    <SiteFooter />
    <MusicPlayer />
    <SupportWidget />
    <CookieConsent />
    <VisitTracker />
    <PWA />
  </>;
}
