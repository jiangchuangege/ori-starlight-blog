"use client";

import { LoaderCircle, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { uploadFile } from "./api";
import { Button, useToast } from "./ui";
import { errorMessage } from "./utils";

export interface UploadedMedia { id?: string; url: string; thumbnail?: string; originalName?: string; mimeType?: string; size?: number }

export function UploadField({ accept, onUploaded, label = "上传文件", endpoint = "/media", extra, disabled, className, validate }: { accept: string; onUploaded: (media: UploadedMedia) => void; label?: string; endpoint?: string; extra?: Record<string, string>; disabled?: boolean; className?: string; validate?: (file: File) => void | Promise<void> }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const { toast } = useToast();

  async function upload(file?: File) {
    if (!file) return;
    try { await validate?.(file); } catch (error) { toast(errorMessage(error), "error"); if (inputRef.current) inputRef.current.value = ""; return; }
    setProgress(0);
    try {
      const media = await uploadFile<UploadedMedia>(file, setProgress, endpoint, extra);
      if (!media.url) throw new Error("上传成功，但响应中缺少文件地址");
      onUploaded(media);
      toast("文件上传成功");
    } catch (error) {
      toast(errorMessage(error), "error");
    } finally {
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className={className}>
      <input ref={inputRef} type="file" accept={accept} className="sr-only" onChange={(event) => void upload(event.target.files?.[0])} disabled={disabled || progress !== null} aria-label={label} />
      <Button type="button" variant="secondary" disabled={disabled || progress !== null} onClick={() => inputRef.current?.click()}>{progress !== null ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{progress !== null ? `上传中 ${progress}%` : label}</Button>
      {progress !== null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${progress}%` }} /></div>}
    </div>
  );
}
