export type PostCardData = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content?: string;
  cover?: string | null;
  status?: string;
  visibility?: "public" | "private" | "password" | "login" | string;
  publishedAt?: string | Date | null;
  createdAt?: string | Date;
  pinned?: boolean;
  views: number;
  likes: number;
  readingTime: number;
  seoTitle?: string | null;
  seoDescription?: string | null;
  category?: { id: string; name: string; slug: string } | null;
  tags?: { tag: { id: string; name: string; slug: string } }[] | { id: string; name: string; slug: string }[];
  _count?: { comments: number };
};

export type MusicTrack = {
  id: string;
  name: string;
  artist: string;
  album?: string;
  cover?: string | null;
  src: string;
  lyrics?: string;
  enabled?: boolean;
  playCount?: number;
};

export type Pagination = { page: number; pageSize: number; total: number; totalPages: number };

export type PublicSettings = Record<string, string> & {
  siteName?: string;
  tagline?: string;
  backgroundVideo?: string;
  backgroundPoster?: string;
  mobilePoster?: string;
  themeColor?: string;
  playerEnabled?: string;
  defaultVolume?: string;
  icp?: string;
  footerText?: string;
};
