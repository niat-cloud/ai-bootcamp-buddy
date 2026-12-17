"use client";

import { memo, useState } from "react";
import type { ChatMessage } from "@/lib/clientStore";
import type { ActionId, PublicLinks } from "@/lib/types";
import { BotAvatar, UserAvatar } from "./Bot";
import { CheckIcon, CopyIcon, FileIcon, LinkIcon, MailIcon, ThumbDownIcon, ThumbUpIcon } from "./Icons";
import { Markdown } from "./Markdown";

export function supportMailto(email: string): string {
  return `mailto:${email}?subject=${encodeURIComponent("NIAT AI Bootcamp question")}`;
}

interface Props {
  message: ChatMessage;
  links: PublicLinks;
  streaming: boolean;
  isLast: boolean;
  onFeedback: (id: string, value: "up" | "down") => void;
  onFollowup: (text: string) => void;
  onRetry: () => void;
}

function ActionButton({ id, links, lang, day }: { id: ActionId; links: PublicLinks; lang: string; day: string }) {
  const cls =
    "inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-4 py-2 text-[15px] font-semibold text-white shadow-soft transition-colors hover:bg-brand-dark";
  if (id === "support" && links.supportEmail) {
    return (
      <a href={supportMailto(links.supportEmail)} className={cls}>
        <MailIcon width={18} height={18} /> Email {links.supportEmail}
      </a>
    );
  }
  if (id === "join_session") {
    // Links are grouped by day, then by session language. Show the day the user asked about (or the
    // only day there is), and within it the language of the reply, or every language if none matches.
    const days = Object.keys(links.sessions.byDay);
    const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
    const picked = days.filter((d) => same(d, day));
    const showDays = picked.length ? picked : days;
    return (
      <>
        {showDays.flatMap((d) => {
          const all = Object.entries(links.sessions.byDay[d]);
          const match = all.filter(([name]) => same(name, lang));
          return (match.length ? match : all).map(([name, url]) => (
            <a key={d + name} href={url} target="_blank" rel="noopener noreferrer" className={cls}>
              <LinkIcon width={18} height={18} /> Join the {name} session ({d})
            </a>
          ));
        })}
      </>
    );
  }
  const link =
    id === "register" ? links.registration : id === "apply_niat" ? links.niatApplication : id === "website" ? links.website : null;
  if (!link?.url) return null;
  return (
    <a href={link.url} target="_blank" rel="noopener noreferrer" className={cls}>
      <LinkIcon width={18} height={18} /> {link.label}
    </a>
  );
}

function MessageBubbleImpl({ message, links, streaming, isLast, onFeedback, onFollowup, onRetry }: Props) {
  const [copied, setCopied] = useState(false);

  if (message.role === "user") {
    return (
      <div className="flex items-end justify-end gap-2">
        <div className="min-w-0 max-w-[80%] sm:max-w-[72%]">
          {message.attachments && message.attachments.length > 0 && (
            <div className="mb-1.5 flex flex-wrap justify-end gap-1.5">
              {message.attachments.map((a, i) => (
                <span key={i} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-white px-2 py-1 text-xs text-muted">
                  <FileIcon width={14} height={14} className="shrink-0" />
                  <span className="truncate">{a.name}</span>
                </span>
              ))}
            </div>
          )}
          {message.content && (
            <div className="whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-[15px] leading-relaxed text-white [overflow-wrap:anywhere]">
              {message.content}
            </div>
          )}
        </div>
        <UserAvatar />
      </div>
    );
  }

  const waiting = streaming && message.content === "";
  const done = !streaming && !message.error && message.content !== "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = message.content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const iconBtn = "flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-cream";

  return (
    <div className="flex items-start justify-start gap-2">
      <BotAvatar />
      <div className="min-w-0 max-w-[84%] sm:max-w-[78%]">
        <div
          className={`rounded-2xl rounded-bl-md px-4 py-3 text-[15px] ${message.error ? "border border-line bg-white text-ink" : "bg-cream text-ink"}`}
          aria-live={streaming ? "polite" : undefined}
        >
          {waiting ? (
            <div className="flex h-6 items-center gap-1.5" role="status" aria-label="The assistant is typing">
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </div>
          ) : message.error ? (
            <div>
              <p className="leading-relaxed">{message.content}</p>
              <button onClick={onRetry} className="mt-2 rounded-lg border border-brand px-3 py-1.5 text-sm font-semibold text-brand-dark hover:bg-cream">
                Try again
              </button>
            </div>
          ) : (
            <Markdown text={message.content} />
          )}
        </div>

        {done && message.meta && message.meta.actions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {message.meta.actions.map((id) => (
              <ActionButton key={id} id={id} links={links} lang={message.meta?.lang ?? ""} day={message.meta?.day ?? ""} />
            ))}
          </div>
        )}

        {done && (
          <div className="mt-1 flex items-center gap-0.5 text-muted">
            <button onClick={copy} className={iconBtn} aria-label={copied ? "Copied" : "Copy answer"} title="Copy">
              {copied ? <CheckIcon width={17} height={17} className="text-brand-dark" /> : <CopyIcon width={17} height={17} />}
            </button>
            <button
              onClick={() => onFeedback(message.id, "up")}
              className={`${iconBtn} ${message.feedback === "up" ? "bg-cream text-brand-dark" : ""}`}
              aria-label="Helpful"
              aria-pressed={message.feedback === "up"}
              title="Helpful"
            >
              <ThumbUpIcon width={17} height={17} />
            </button>
            <button
              onClick={() => onFeedback(message.id, "down")}
              className={`${iconBtn} ${message.feedback === "down" ? "bg-cream text-brand-dark" : ""}`}
              aria-label="Not helpful"
              aria-pressed={message.feedback === "down"}
              title="Not helpful"
            >
              <ThumbDownIcon width={17} height={17} />
            </button>
          </div>
        )}

        {done && isLast && message.meta && message.meta.followups.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {message.meta.followups.map((q) => (
              <button
                key={q}
                onClick={() => onFollowup(q)}
                className="rounded-full border border-brand/60 bg-white px-3.5 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-cream"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export const MessageBubble = memo(MessageBubbleImpl);
