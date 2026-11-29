import type { Metadata } from "next";
import { MusicLibrary } from "@/components/music-library";
import { PageHero } from "@/components/page-hero";

export const metadata: Metadata = { title: "星屿电台", description: "在 Ori 的森林原声中阅读、思考，或只是安静地待一会儿。", alternates: { canonical: "/music" } };
export default function MusicPage() { return <><PageHero eyebrow="Sound of the forest" title="星屿电台" description="音乐是文字之外的另一种叙事。点击任意歌曲开始播放，切换页面时旋律也会继续。" /><MusicLibrary /></>; }
