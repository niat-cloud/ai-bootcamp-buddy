"use client";

import { useState } from "react";
import type { Chat } from "@/lib/clientStore";
import { ChatIcon, CheckIcon, CloseIcon, PencilIcon, PlusIcon, TrashIcon } from "./Icons";

interface Props {
  chats: Chat[];
  activeId: string | null;
  open: boolean;
  onClose: () => void;
  onNew: () => void;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

export function Sidebar({ chats, activeId, open, onClose, onNew, onSelect, onRename, onDelete }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const saveRename = () => {
    if (editingId && draft.trim()) onRename(editingId, draft.trim().slice(0, 60));
    setEditingId(null);
  };

  return (
    <>
      {/* Dim the page behind the drawer on mobile */}
      <div
        className={`fixed inset-0 z-30 bg-ink/30 transition-opacity md:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={onClose}
        aria-hidden
      />
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[84%] max-w-72 flex-col border-r border-line bg-white transition-transform duration-200 md:static md:z-auto md:w-72 md:translate-x-0 ${open ? "translate-x-0 shadow-soft" : "-translate-x-full"}`}
        aria-label="Chat history"
      >
        <div className="flex items-center gap-2 p-3">
          <button
            onClick={onNew}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-semibold text-white transition-colors hover:bg-brand-dark"
          >
            <PlusIcon width={18} height={18} /> New chat
          </button>
          <button
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-cream md:hidden"
            aria-label="Close chat history"
          >
            <CloseIcon />
          </button>
        </div>

        <p className="px-4 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Your chats</p>

        <nav className="flex-1 overflow-y-auto px-2 pb-3">
          {chats.length === 0 && (
            <p className="px-2 py-3 text-sm leading-relaxed text-muted">
              Your past chats will appear here. They are saved only in this browser.
            </p>
          )}
          <ul className="space-y-1">
            {chats.map((chat) => {
              const active = chat.id === activeId;
              if (editingId === chat.id) {
                return (
                  <li key={chat.id} className="flex items-center gap-1 rounded-xl bg-cream p-1.5">
                    <input
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveRename();
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      onBlur={saveRename}
                      maxLength={60}
                      aria-label="Chat name"
                      className="min-w-0 flex-1 rounded-lg border border-line bg-white px-2 py-1.5 text-base text-ink md:text-sm"
                    />
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={saveRename}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-brand-dark hover:bg-white"
                      aria-label="Save name"
                    >
                      <CheckIcon width={18} height={18} />
                    </button>
                  </li>
                );
              }
              return (
                <li key={chat.id} className={`group flex items-center rounded-xl ${active ? "bg-cream" : "hover:bg-cream/60"}`}>
                  <button
                    onClick={() => onSelect(chat.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 py-2.5 text-left"
                    aria-current={active ? "page" : undefined}
                  >
                    <ChatIcon width={16} height={16} className={`shrink-0 ${active ? "text-brand-dark" : "text-muted"}`} />
                    <span className={`truncate text-sm ${active ? "font-semibold text-ink" : "text-ink"}`}>{chat.title}</span>
                  </button>
                  <div className={`flex shrink-0 pr-1 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100 ${active ? "md:opacity-100" : ""}`}>
                    <button
                      onClick={() => {
                        setEditingId(chat.id);
                        setDraft(chat.title);
                      }}
                      className="flex h-9 w-8 items-center justify-center rounded-lg text-muted hover:text-ink"
                      aria-label={`Rename chat: ${chat.title}`}
                    >
                      <PencilIcon width={16} height={16} />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Delete "${chat.title}"? This cannot be undone.`)) onDelete(chat.id);
                      }}
                      className="flex h-9 w-8 items-center justify-center rounded-lg text-muted hover:text-ink"
                      aria-label={`Delete chat: ${chat.title}`}
                    >
                      <TrashIcon width={16} height={16} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
    </>
  );
}
