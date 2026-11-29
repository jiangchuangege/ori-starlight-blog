"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Inbox,
  LoaderCircle,
  Search,
  X,
} from "lucide-react";
import {
  ButtonHTMLAttributes,
  createContext,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
  useCallback,
  useContext,
  useEffect,
  useId,
  useState,
} from "react";
import { cx } from "./utils";

export function Button({
  className,
  variant = "primary",
  size = "md",
  loading,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "icon";
  loading?: boolean;
}) {
  return (
    <button
      className={cx(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-medium outline-none transition focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" && "h-8 px-3 text-xs",
        size === "md" && "h-10 px-4 text-sm",
        size === "icon" && "h-9 w-9",
        variant === "primary" && "bg-violet-600 text-white shadow-sm shadow-violet-200 hover:bg-violet-700",
        variant === "secondary" && "border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700",
        variant === "ghost" && "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
        variant === "danger" && "bg-rose-600 text-white shadow-sm hover:bg-rose-700",
        className,
      )}
      type={type}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export const Input = ({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) => (
  <input
    className={cx(
      "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100 disabled:bg-slate-50 disabled:text-slate-500",
      className,
    )}
    {...props}
  />
);

export const Textarea = ({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea
    className={cx(
      "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100 disabled:bg-slate-50",
      className,
    )}
    {...props}
  />
);

export const Select = ({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select
    className={cx(
      "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100",
      className,
    )}
    {...props}
  >
    {children}
  </select>
);

export function Field({ label, hint, error, required, children, className }: { label: string; hint?: string; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block space-y-1.5", className)}>
      <span className="flex items-center justify-between gap-3 text-sm font-medium text-slate-700">
        <span>{label}{required && <span className="ml-1 text-rose-500" aria-hidden="true">*</span>}</span>
        {hint && <span className="text-xs font-normal text-slate-400">{hint}</span>}
      </span>
      {children}
      {error && <span role="alert" className="block text-xs text-rose-600">{error}</span>}
    </label>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-2xl border border-slate-200/80 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.04)]", className)}>{children}</section>;
}

export function Badge({ children, tone = "slate", className }: { children: ReactNode; tone?: "slate" | "green" | "amber" | "red" | "violet" | "blue"; className?: string }) {
  const tones = {
    slate: "bg-slate-100 text-slate-600 ring-slate-200",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    amber: "bg-amber-50 text-amber-700 ring-amber-200",
    red: "bg-rose-50 text-rose-700 ring-rose-200",
    violet: "bg-violet-50 text-violet-700 ring-violet-200",
    blue: "bg-sky-50 text-sky-700 ring-sky-200",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", tones[tone], className)}>{children}</span>;
}

export function StatusBadge({ status }: { status?: string | boolean | null }) {
  const value = String(status ?? "");
  const tone = ["published", "approved", "active", "enabled", "completed", "true"].includes(value)
    ? "green"
    : ["pending", "draft", "scheduled"].includes(value)
      ? "amber"
      : ["rejected", "disabled", "banned", "false", "failed"].includes(value)
        ? "red"
        : "slate";
  const labels: Record<string, string> = {
    published: "已发布", draft: "草稿", scheduled: "定时", pending: "待审核", approved: "已通过",
    rejected: "已拒绝", withdrawn: "已撤回", trash: "回收站", active: "启用", disabled: "停用", banned: "已禁用", completed: "已完成",
    true: "已启用", false: "已停用", failed: "失败",
  };
  return <Badge tone={tone}>{labels[value] || value || "未知"}</Badge>;
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className={cx("relative h-6 w-11 rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:opacity-50", checked ? "bg-violet-600" : "bg-slate-300")}>
      <span className={cx("absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all", checked ? "left-6" : "left-1")} />
    </button>
  );
}

export function SearchBox({ value, onChange, placeholder = "搜索…", className, onSubmit }: { value: string; onChange: (value: string) => void; placeholder?: string; className?: string; onSubmit?: () => void }) {
  return (
    <div className={cx("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <Input value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") onSubmit?.(); }} placeholder={placeholder} className="pl-9" aria-label={placeholder} />
    </div>
  );
}

export function LoadingState({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5" role="status" aria-label="正在加载">
      {Array.from({ length: rows }).map((_, index) => <div key={index} className="h-12 animate-pulse rounded-xl bg-slate-100" style={{ opacity: 1 - index * 0.1 }} />)}
    </div>
  );
}

export function EmptyState({ title = "暂无数据", description = "当前条件下没有找到记录。", action }: { title?: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 rounded-2xl bg-slate-100 p-4 text-slate-400"><Inbox className="h-7 w-7" /></div>
      <h3 className="font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center" role="alert">
      <AlertCircle className="mb-3 h-8 w-8 text-rose-500" />
      <p className="font-medium text-slate-800">加载失败</p>
      <p className="mt-1 text-sm text-slate-500">{message}</p>
      {retry && <Button variant="secondary" size="sm" className="mt-4" onClick={retry}>重新加载</Button>}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div><h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>{description && <p className="mt-1 text-sm text-slate-500">{description}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, description, children, size = "md" }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; size?: "sm" | "md" | "lg" | "xl" | "full" }) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", handler); document.body.style.overflow = previous; };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby={titleId} initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} transition={{ duration: 0.18 }} className={cx("flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl", size === "sm" && "max-w-md", size === "md" && "max-w-xl", size === "lg" && "max-w-3xl", size === "xl" && "max-w-5xl", size === "full" && "h-[92vh] max-w-[96vw]")}>
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <div><h2 id={titleId} className="text-lg font-semibold text-slate-900">{title}</h2>{description && <p className="mt-1 text-sm text-slate-500">{description}</p>}</div>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="关闭弹窗"><X className="h-5 w-5" /></Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title = "确认操作", description, confirmText = "确认", loading, danger = true }: { open: boolean; onClose: () => void; onConfirm: () => void; title?: string; description: ReactNode; confirmText?: string; loading?: boolean; danger?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <div className="p-6"><div className="mb-5 flex gap-3"><div className={cx("rounded-full p-2", danger ? "bg-rose-50 text-rose-600" : "bg-violet-50 text-violet-600")}><AlertCircle className="h-5 w-5" /></div><div className="text-sm leading-6 text-slate-600">{description}</div></div><div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>取消</Button><Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmText}</Button></div></div>
    </Modal>
  );
}

export function PaginationBar({ page, totalPages, total, onChange }: { page: number; totalPages: number; total?: number; onChange: (page: number) => void }) {
  if (totalPages <= 1 && page === 1) return null;
  return (
    <nav className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row" aria-label="分页">
      <span className="text-xs text-slate-500">第 {page} / {Math.max(totalPages, 1)} 页{total !== undefined && `，共 ${total} 条`}</span>
      <div className="flex items-center gap-2"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="上一页"><ChevronLeft className="h-4 w-4" />上一页</Button><Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="下一页">下一页<ChevronRight className="h-4 w-4" /></Button></div>
    </nav>
  );
}

interface ToastItem { id: number; message: string; type: "success" | "error" | "info" }
const ToastContext = createContext<{ toast: (message: string, type?: ToastItem["type"]) => void }>({ toast: () => undefined });
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const toast = useCallback((message: string, type: ToastItem["type"] = "success") => {
    const id = Date.now() + Math.random();
    setItems((current) => [...current, { id, message, type }]);
    window.setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), 3500);
  }, []);
  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed right-4 top-4 z-[150] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2" aria-live="polite">
        <AnimatePresence>{items.map((item) => <motion.div key={item.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className={cx("pointer-events-auto flex items-start gap-3 rounded-xl border bg-white p-4 text-sm shadow-xl", item.type === "success" && "border-emerald-100 text-emerald-800", item.type === "error" && "border-rose-100 text-rose-800", item.type === "info" && "border-sky-100 text-sky-800")} role="status">{item.type === "success" ? <Check className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}<span className="flex-1">{item.message}</span><button aria-label="关闭提示" onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}><X className="h-4 w-4" /></button></motion.div>)}</AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
