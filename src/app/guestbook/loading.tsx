export default function GuestbookLoading() {
  return <div className="section-shell pb-12 pt-36 md:pt-44" aria-label="留言加载中" aria-busy="true"><div className="skeleton h-3 w-36 rounded-full" /><div className="skeleton mt-5 h-12 w-64 rounded-2xl" /><div className="skeleton mt-5 h-4 w-full max-w-xl rounded-full" /><div className="mt-14 grid gap-8 lg:grid-cols-[.85fr_1.15fr]"><div className="skeleton h-[500px] rounded-[28px]" /><div className="skeleton h-[620px] rounded-[28px]" /></div><p className="sr-only" role="status">正在加载留言与回复</p></div>;
}
