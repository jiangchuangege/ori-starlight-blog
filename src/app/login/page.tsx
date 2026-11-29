import type { Metadata } from "next";
import { AccountForms } from "@/components/account-forms";
import { PageHero } from "@/components/page-hero";
import { getPublicSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "登录", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; pending?: string }> }) {
  const [settings, query] = await Promise.all([getPublicSettings(), searchParams]);
  return (
    <main className="section-shell pb-24">
      <PageHero eyebrow="WELCOME BACK" title="登录星屿" description="登录后阅读专属文章、收藏内容并查看阅读历史。" center />
      <AccountForms
        registrationEnabled={settings.registrationEnabled === "true"}
        qqEnabled={settings.qqOAuthEnabled === "true"}
        nextPath={query.next || "/me/favorites"}
        oauthError={query.error || null}
        pending={query.pending === "1"}
      />
    </main>
  );
}
