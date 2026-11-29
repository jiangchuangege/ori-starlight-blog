import { notFound } from "next/navigation";
import { getPublicSettings } from "@/lib/settings";
import { PublicWritingGuide } from "@/components/public-writing-guide";

export const metadata = { title: "如何写作 · Ori Starlight" };

export default async function AboutWritingPage() {
  const settings = await getPublicSettings();
  if (settings.aboutWritingEnabled !== "true") notFound();
  return <PublicWritingGuide />;
}
