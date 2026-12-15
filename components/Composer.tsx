"use client";

import { useEffect, useRef, useState } from "react";
import { prepareFile, totalBase64, type PendingFile } from "@/lib/clientFiles";
import { LIMITS } from "@/lib/types";
import { ClipIcon, CloseIcon, FileIcon, SendIcon, StopIcon } from "./Icons";

interface Props {
  streaming: boolean;
  onSend: (text: string, files: PendingFile[]) => void;
  onStop: () => void;
}

export function Composer({ streaming, onSend, onStop }: Props) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Grow the box with the text, up to about six lines.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }, [text]);

  const addFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setNotice("");
    setBusy(true);
    const next = [...files];
    const problems: string[] = [];
    for (const file of Array.from(list)) {
      if (next.length >= LIMITS.maxFiles) {
        problems.push(`You can attach up to ${LIMITS.maxFiles} files per message.`);
        break;
      }
      const result = await prepareFile(file);
      if (typeof result === "string") {
        problems.push(result);
        continue;
      }
      if (totalBase64([...next, result]) > LIMITS.maxTotalBase64) {
        problems.push(`"${file.name}" was not added: the files in one message can be about 3 MB in total. Please send a smaller file.`);
        continue;
      }
      next.push(result);
    }
    setFiles(next);
    setNotice(problems.join(" "));
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const canSend = !streaming && !busy && (text.trim() !== "" || files.length > 0);

  const submit = () => {
    if (!canSend) return;
    onSend(text.trim(), files);
    setText("");
    setFiles([]);
    setNotice("");
  };

  return (
    <div className="border-t border-line bg-paper px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
      <div className="mx-auto w-full max-w-3xl">
        {files.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-2" aria-label="Files to send">
            {files.map((f) => (
              <li key={f.id} className="flex max-w-full items-center gap-2 rounded-xl border border-line bg-cream py-1.5 pl-1.5 pr-1">
                {f.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.previewUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-brand-dark">
                    <FileIcon width={18} height={18} />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block max-w-36 truncate text-xs font-medium text-ink">{f.name}</span>
                  <span className="block text-[11px] text-muted">{f.sizeLabel}</span>
                </span>
                <button
                  onClick={() => setFiles(files.filter((x) => x.id !== f.id))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white hover:text-ink"
                  aria-label={`Remove ${f.name}`}
                >
                  <CloseIcon width={16} height={16} />
                </button>
              </li>
            ))}
          </ul>
        )}

        {notice && (
          <p className="mb-2 rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink" role="alert">
            {notice}
          </p>
        )}

        <div className="flex items-end gap-1.5 rounded-2xl border border-line bg-white p-1.5 shadow-soft focus-within:border-brand">
          <input
            ref={fileRef}
            type="file"
            accept={LIMITS.allowedTypes.join(",")}
            multiple
            hidden
            onChange={(e) => addFiles(e.target.files)}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={streaming || busy || files.length >= LIMITS.maxFiles}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-cream hover:text-ink disabled:opacity-40"
            aria-label="Attach an image or PDF"
            title="Attach an image or PDF (up to 3 files, 5 MB each)"
          >
            <ClipIcon />
          </button>
          <textarea
            ref={boxRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            maxLength={LIMITS.maxMessageChars}
            placeholder="Ask about the AI Bootcamp…"
            aria-label="Your message"
            className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-1.5 py-2.5 text-base leading-6 text-ink outline-none focus-visible:outline-none placeholder:text-muted"
          />
          {streaming ? (
            <button
              onClick={onStop}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white hover:bg-brand-dark"
              aria-label="Stop the answer"
            >
              <StopIcon />
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={!canSend}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white transition-colors hover:bg-brand-dark disabled:opacity-40"
              aria-label="Send message"
            >
              <SendIcon />
            </button>
          )}
        </div>
        <p className="mt-1.5 text-center text-[11px] leading-snug text-muted">
          I&apos;m an AI assistant. I answer from the official NIAT AI Bootcamp information.
        </p>
      </div>
    </div>
  );
}
