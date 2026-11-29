export default function Loading() {
  return <div className="section-shell pb-20 pt-32" aria-label="页面加载中"><div className="skeleton mb-6 h-5 w-32 rounded-full" /><div className="skeleton mb-10 h-12 w-2/3 max-w-lg rounded-2xl" /><div className="grid gap-6 md:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="glass-panel overflow-hidden rounded-3xl p-4"><div className="skeleton h-48 rounded-2xl" /><div className="skeleton mt-5 h-5 w-4/5 rounded" /><div className="skeleton mt-3 h-4 w-full rounded" /><div className="skeleton mt-2 h-4 w-2/3 rounded" /></div>)}</div></div>;
}
