"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPayload, type PendingFile } from "@/lib/clientFiles";
import { countMessageSent, getDeviceId, loadChats, messagesSentToday, saveChats, titleFrom, uuid, type Chat, type ChatMessage } from "@/lib/clientStore";
import { DAILY_CAP_MESSAGE, DAILY_MESSAGE_CAP } from "@/lib/limits";
import type { ChatRequestBody, PublicLinks, StreamEvent } from "@/lib/types";
import { BotMascot } from "./Bot";
import { Composer } from "./Composer";
import { CloseIcon, MailIcon, MenuIcon } from "./Icons";
import { MessageBubble, supportMailto } from "./MessageBubble";
import { Sidebar } from "./Sidebar";

const SUGGESTIONS = [
  "How do I register?",
  "When are the sessions?",
  "Will I get a certificate?",
  "Is it free?",
  "Do I need a laptop?",
  "What will I build?",
];

const NETWORK_ERROR = "Could not reach the assistant. Please check your internet connection and try again.";

/** What the server needs to know about an earlier message. Old files are not sent again. */
function historyText(m: ChatMessage): string {
  if (m.role === "user" && m.attachments?.length) {
    const names = m.attachments.map((a) => a.name).join(", ");
    return `${m.content}\n[The user attached earlier: ${names}]`.trim();
  }
  return m.content;
}

/** embed: true when the chat runs inside the website widget, which adds a close button. */
export function ChatApp({ links, embed = false }: { links: PublicLinks; embed?: boolean }) {
  const [deviceId, setDeviceId] = useState("");
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [streamingChatId, setStreamingChatId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Changes when the user opens another chat, which clears the message box.
  const [composerKey, setComposerKey] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);

  // Load the device ID and saved chats once, in the browser.
  useEffect(() => {
    // localStorage only exists in the browser, so this has to run after the first render.
    /* eslint-disable react-hooks/set-state-in-effect */
    const id = getDeviceId();
    setDeviceId(id);
    setChats(loadChats(id));
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Save after every change, but not on every streamed token.
  useEffect(() => {
    if (loaded && deviceId && streamingChatId === null) saveChats(deviceId, chats);
  }, [chats, loaded, deviceId, streamingChatId]);

  const sorted = useMemo(() => [...chats].sort((a, b) => b.updatedAt - a.updatedAt), [chats]);
  const active = chats.find((c) => c.id === activeId) ?? null;
  const messages = useMemo(() => active?.messages ?? [], [active]);
  const streaming = streamingChatId !== null;

  // Follow the answer as it streams, unless the user has scrolled up to read.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // The welcome screen starts at the top; a conversation follows the newest message.
    if (messages.length === 0) el.scrollTop = 0;
    else if (stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, activeId]);

  const patchMessage = useCallback((chatId: string, msgId: string, patch: (m: ChatMessage) => ChatMessage) => {
    setChats((all) =>
      all.map((c) => (c.id === chatId ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? patch(m) : m)) } : c)),
    );
  }, []);

  const send = async (text: string, files: PendingFile[] = [], baseMessages?: ChatMessage[]) => {
      if (!deviceId || abortRef.current) return;
      // eslint-disable-next-line react-hooks/purity -- runs when the user sends a message, not during render
      const now = Date.now();
      const userMsg: ChatMessage = {
        id: uuid(),
        role: "user",
        content: text,
        ...(files.length ? { attachments: files.map((f) => ({ name: f.name, mediaType: f.mediaType })) } : {}),
      };
      const botMsg: ChatMessage = { id: uuid(), role: "assistant", content: "" };

      const existing = chats.find((c) => c.id === activeId);
      const chatId = existing?.id ?? uuid();
      const previous = baseMessages ?? existing?.messages ?? [];

      setChats((all) => {
        const updated: Chat = existing
          ? { ...existing, updatedAt: now, messages: [...previous, userMsg, botMsg] }
          : {
              id: chatId,
              title: titleFrom(text, files[0]?.name ?? "New chat"),
              createdAt: now,
              updatedAt: now,
              messages: [userMsg, botMsg],
            };
        return existing ? all.map((c) => (c.id === chatId ? updated : c)) : [updated, ...all];
      });
      setActiveId(chatId);
      setStreamingChatId(chatId);
      stickRef.current = true;

      const body: ChatRequestBody = {
        deviceId,
        chatId,
        messages: [
          ...previous.filter((m) => !m.error && m.content).map((m) => ({ role: m.role, content: historyText(m) })),
          { role: "user", content: text },
        ],
        ...(files.length ? { attachments: toPayload(files) } : {}),
      };

      const controller = new AbortController();
      abortRef.current = controller;
      const fail = (message: string) =>
        patchMessage(chatId, botMsg.id, (m) => (m.content ? m : { ...m, content: message, error: true }));

      try {
        if (messagesSentToday(deviceId) >= DAILY_MESSAGE_CAP) {
          fail(DAILY_CAP_MESSAGE);
          return;
        }
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const data = (await res.json().catch(() => null)) as { error?: string } | null;
          fail(
            data?.error ??
              (res.status === 413 ? "Those files are too large to send. Please attach smaller files." : NETWORK_ERROR),
          );
          return;
        }
        countMessageSent(deviceId);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let pending = "";
        const handle = (line: string) => {
          if (!line.trim()) return;
          let event: StreamEvent;
          try {
            event = JSON.parse(line) as StreamEvent;
          } catch {
            return;
          }
          if (event.t === "delta") patchMessage(chatId, botMsg.id, (m) => ({ ...m, content: m.content + event.v }));
          else if (event.t === "meta") patchMessage(chatId, botMsg.id, (m) => ({ ...m, content: m.content.trimEnd(), meta: event.v }));
          else if (event.t === "error") fail(event.v);
        };
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          pending += decoder.decode(value, { stream: true });
          const lines = pending.split("\n");
          pending = lines.pop() ?? "";
          lines.forEach(handle);
        }
        handle(pending);
        // A stream that ended without any text means the connection was cut.
        fail(NETWORK_ERROR);
      } catch {
        if (!controller.signal.aborted) fail(NETWORK_ERROR);
      } finally {
        abortRef.current = null;
        setStreamingChatId(null);
        // If the user pressed Stop before any text arrived, remove the empty bubble.
        setChats((all) =>
          all.map((c) =>
            c.id === chatId ? { ...c, messages: c.messages.filter((m) => m.id !== botMsg.id || m.content !== "") } : c,
          ),
        );
      }
  };

  const stop = () => abortRef.current?.abort();

  const retry = () => {
    if (!active || streaming) return;
    const msgs = active.messages;
    const last = msgs[msgs.length - 1];
    const question = msgs[msgs.length - 2];
    if (!last?.error || question?.role !== "user") return;
    // Files are not kept in the browser, so a retry re-sends the text only.
    void send(question.content || "Please look at the file I attached.", [], msgs.slice(0, -2));
  };

  const setFeedback = (msgId: string, value: "up" | "down") => {
    if (!activeId) return;
    patchMessage(activeId, msgId, (m) => ({ ...m, feedback: m.feedback === value ? undefined : value }));
  };

  const followup = (q: string) => void send(q);

  const newChat = () => {
    if (streaming) stop();
    setActiveId(null);
    setDrawerOpen(false);
    setComposerKey((k) => k + 1);
  };

  const selectChat = (id: string) => {
    if (streaming && id !== streamingChatId) stop();
    setActiveId(id);
    setDrawerOpen(false);
    setComposerKey((k) => k + 1);
    stickRef.current = true;
  };

  const renameChat = (id: string, title: string) => setChats((all) => all.map((c) => (c.id === id ? { ...c, title } : c)));

  const deleteChat = (id: string) => {
    if (id === streamingChatId) stop();
    setChats((all) => all.filter((c) => c.id !== id));
    if (id === activeId) setActiveId(null);
  };

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <header className="relative z-20 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-white px-2 sm:px-4">
        <button
          onClick={() => setDrawerOpen(true)}
          className="flex h-11 w-11 items-center justify-center rounded-xl text-ink hover:bg-cream md:hidden"
          aria-label="Open chat history"
        >
          <MenuIcon />
        </button>
        {/* Shield on phones, full NIAT logo on wider screens */}
        <Image src="/logo-mark.png" alt="NIAT logo" width={40} height={40} className="h-10 w-10 sm:hidden" priority />
        <Image src="/logo.png" alt="NIAT: NxtWave of Innovation in Advanced Technologies" width={406} height={96} className="hidden h-11 w-auto sm:block" priority />
        <span className="mx-1 hidden h-8 w-px bg-line sm:block" aria-hidden />
        <h1 className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight text-ink sm:text-lg">
          <span className="sm:hidden">NIAT </span>AI Bootcamp Assistant
        </h1>
        {(links.supportForm.url || links.supportEmail) && (
          <a
            href={links.supportForm.url || supportMailto(links.supportEmail)}
            {...(links.supportForm.url ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="group relative flex h-10 shrink-0 items-center gap-2 rounded-xl bg-brand px-3 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
            aria-label={links.supportForm.url ? "Query Form" : "Email our team"}
          >
            <MailIcon width={18} height={18} />
            <span className="hidden sm:inline">{links.supportForm.url ? "Query Form" : "Email our team"}</span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 top-full z-50 mt-2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 sm:hidden"
            >
              {links.supportForm.url ? "Query Form" : "Email our team"}
            </span>
          </a>
        )}
        {embed && (
          <button
            onClick={() => window.parent.postMessage({ type: "niat-chat:close" }, "*")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink hover:bg-cream"
            aria-label="Close chat"
          >
            <CloseIcon />
          </button>
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        <Sidebar
          chats={sorted}
          activeId={activeId}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onNew={newChat}
          onSelect={selectChat}
          onRename={renameChat}
          onDelete={deleteChat}
        />

        <main className="flex min-w-0 flex-1 flex-col">
          <div
            ref={scrollRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
            className="flex-1 overflow-y-auto"
          >
            {messages.length === 0 ? (
              <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center px-5 py-6 text-center">
                <BotMascot size={embed ? 92 : 112} />
                <h2 className="mt-4 text-2xl font-semibold tracking-tight text-ink">
                  Hi! Ask me about the <span className="whitespace-nowrap text-brand">AI Bootcamp</span>
                </h2>
                <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted">
                  Ask me anything about the NIAT AI Bootcamp. You can write in your own language.
                </p>
                <p className="mt-2 text-sm text-muted" lang="mul">
                  English · हिंदी · मराठी · తెలుగు · தமிழ் · ಕನ್ನಡ · മലയാളം · Español
                </p>
                <div className="mt-7 grid w-full grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {SUGGESTIONS.map((q) => (
                    <button
                      key={q}
                      onClick={() => void send(q)}
                      disabled={!loaded}
                      className="min-h-14 rounded-2xl border border-line bg-white px-3 py-3 text-sm font-medium text-ink shadow-soft transition-colors hover:border-brand hover:bg-cream"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto w-full max-w-3xl space-y-4 px-3 py-5 sm:px-5">
                {messages.map((m, i) => (
                  <MessageBubble
                    key={m.id}
                    message={m}
                    links={links}
                    streaming={streamingChatId === activeId && i === messages.length - 1 && m.role === "assistant"}
                    isLast={i === messages.length - 1}
                    onFeedback={setFeedback}
                    onFollowup={followup}
                    onRetry={retry}
                  />
                ))}
              </div>
            )}
          </div>

          <Composer key={composerKey} streaming={streaming} onSend={send} onStop={stop} />
        </main>
      </div>
    </div>
  );
}
