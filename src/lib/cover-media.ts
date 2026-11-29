// 判断一个封面 URL 是否为视频（mp4/webm/ogv/mov/m4v）。
// 用于在渲染时决定用 <video> 还是 <img>：视频自动静音循环播放，
// 普通图片（含 gif/webp 动图）走 <img> 由浏览器原生驱动动画。

const VIDEO_EXT = /\.(mp4|webm|ogv|mov|m4v)(?:[?#].*)?$/i;

export function isVideoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return VIDEO_EXT.test(url);
}

// 社交分享（OG/Twitter）只支持图片：封面是视频时回退到默认海报，避免分享卡片裂图。
export function shareImageUrl(cover: string | null | undefined, fallback = "/images/poster.jpg"): string {
  if (cover && !isVideoUrl(cover)) return cover;
  return fallback;
}
