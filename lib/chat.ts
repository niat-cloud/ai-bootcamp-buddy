// Server-only: builds the Claude request and reads the META block out of the reply.
import Anthropic from "@anthropic-ai/sdk";
import { loadKnowledgeText, loadLinks } from "./knowledge";
import { buildInstructions, buildKnowledgeBlock, META_MARKER, REPLY_MARKER } from "./prompt";
import { LIMITS, type ActionId, type AttachmentPayload, type PublicLinks, type ReplyMeta, type ReplyStatus } from "./types";

export const DEFAULT_MODEL = "claude-haiku-5-5";

export function getModel(): string {
  return process.env.CLAUDE_MODEL?.trim() || DEFAULT_MODEL;
}

let client: Anthropic | null = null;
/** The key is read from ANTHROPIC_API_KEY on the server. It never reaches the browser. */
export function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

export type ChatTurn = { role: "user" | "assistant"; content: string };

/** Keeps the last turns, starting with a user turn and strictly alternating, as the API expects. */
export function normaliseTurns(turns: ChatTurn[]): ChatTurn[] {
  const out: ChatTurn[] = [];
  for (const t of turns) {
    const content = t.content.trim().slice(0, t.role === "user" ? LIMITS.maxMessageChars : 6000);
    if (!content) continue;
    const last = out[out.length - 1];
    if (last && last.role === t.role) last.content += "\n\n" + content;
    else out.push({ role: t.role, content });
  }
  let recent = out.slice(-LIMITS.maxHistoryMessages);
  while (recent.length && recent[0].role !== "user") recent = recent.slice(1);
  return recent;
}

function attachmentBlocks(files: AttachmentPayload[]): Anthropic.ContentBlockParam[] {
  return files.map((f): Anthropic.ContentBlockParam =>
    f.mediaType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: f.data }, title: f.name }
      : {
          type: "image",
          source: {
            type: "base64",
            media_type: f.mediaType as "image/jpeg" | "image/png" | "image/webp" | "image/gif",
            data: f.data,
          },
        },
  );
}

/**
 * turns must end with the user's new message. attachments belong to that last message.
 */
export function buildRequest(turns: ChatTurn[], attachments: AttachmentPayload[] = []): Anthropic.MessageStreamParams {
  const model = getModel();
  const links = loadLinks();

  const messages: Anthropic.MessageParam[] = turns.map((t, i) => {
    const isLast = i === turns.length - 1;
    if (isLast && t.role === "user" && attachments.length > 0) {
      // Files go before the text, as the API recommends.
      return { role: "user", content: [...attachmentBlocks(attachments), { type: "text", text: t.content }] };
    }
    return { role: t.role, content: t.content };
  });

  return {
    model,
    max_tokens: 4096,
    // Two system blocks: the rules, then the knowledge base. The cache breakpoint sits on the last
    // one, so both are cached together and later requests pay about a tenth of the price for them.
    system: [
      { type: "text", text: buildInstructions(links) },
      { type: "text", text: buildKnowledgeBlock(loadKnowledgeText()), cache_control: { type: "ephemeral" } },
    ],
    messages,
    // Medium effort by default (set CLAUDE_EFFORT=low for the fastest, cheapest replies). Thinking stays
    // on (the default): a brief check of the
    // user's language and script before writing makes the language rule far more reliable.
    output_config: { effort: (process.env.CLAUDE_EFFORT?.trim() || "medium") as "low" | "medium" | "high" },
  };
}

const STATUSES: ReplyStatus[] = ["answered", "unanswered", "off_topic", "chat"];

export function parseMeta(raw: string, links: PublicLinks = loadLinks()): ReplyMeta {
  const meta: ReplyMeta = { lang: "", script: "", mixed: false, status: "answered", actions: [], followups: [] };
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return meta;
  try {
    const j = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
    if (typeof j.lang === "string") meta.lang = j.lang.slice(0, 40);
    if (typeof j.script === "string") meta.script = j.script.slice(0, 40);
    meta.mixed = j.mixed === true;
    if (typeof j.day === "string") meta.day = j.day.slice(0, 20);
    if (typeof j.sessionLang === "string") meta.sessionLang = j.sessionLang.slice(0, 40);
    if (STATUSES.includes(j.status as ReplyStatus)) meta.status = j.status as ReplyStatus;
    if (Array.isArray(j.actions)) meta.actions = j.actions.filter((a): a is ActionId => typeof a === "string") as ActionId[];
    if (Array.isArray(j.followups)) {
      meta.followups = j.followups
        .filter((f): f is string => typeof f === "string" && f.trim() !== "")
        .map((f) => f.trim().slice(0, 120))
        .slice(0, 6);
    }
  } catch {
    // Unreadable META: the reply still shows, just without buttons and chips.
  }
  // Only buttons that have a real link behind them. The model never supplies a URL itself.
  const available: Record<ActionId, boolean> = {
    register: links.registration.url !== "",
    join_session: Object.keys(links.sessions.byDay).length > 0,
    website: links.website.url !== "",
    apply_niat: links.niatApplication.url !== "",
    whatsapp: links.whatsapp.url !== "",
    support: links.supportEmail !== "" || links.supportForm.url !== "",
  };
  // A joining link is shown only for the one session language the user picked. Without a valid
  // pick there is no join button at all (never every language at once).
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const days = Object.keys(links.sessions.byDay);
  const day = days.find((d) => same(d, meta.day ?? "")) ?? (days.length === 1 ? days[0] : "");
  const sessionLang = day ? Object.keys(links.sessions.byDay[day]).find((l) => same(l, meta.sessionLang ?? "")) : undefined;
  if (meta.actions.includes("join_session") && day && sessionLang) {
    meta.day = day;
    meta.sessionLang = sessionLang;
  } else {
    meta.actions = meta.actions.filter((a) => a !== "join_session");
    meta.sessionLang = "";
  }
  if (meta.status === "unanswered" && !meta.actions.includes("support")) meta.actions.push("support");
  meta.actions = [...new Set(meta.actions)].filter((a) => available[a] === true);
  return meta;
}

/**
 * Splits streamed text into the visible reply and the hidden META block.
 * It holds back the last few characters so that a half-arrived marker is never shown.
 */
export class MetaSplitter {
  private buffer = "";
  private metaRaw = "";
  private inMeta = false;
  /** Text seen before the reply marker. The model is told to start with the marker; anything it writes before it (notes to itself) is dropped. */
  private pre = "";
  private started = false;

  /** Returns the text that is safe to show now. */
  push(chunk: string): string {
    if (this.inMeta) {
      this.metaRaw += chunk;
      return "";
    }
    if (!this.started) {
      this.pre += chunk;
      const at = this.pre.indexOf(REPLY_MARKER);
      if (at === -1) return "";
      chunk = this.pre.slice(at + REPLY_MARKER.length).replace(/^\s+/, "");
      this.pre = "";
      this.started = true;
    }
    this.buffer += chunk;
    const at = this.buffer.indexOf(META_MARKER);
    if (at !== -1) {
      const visible = this.buffer.slice(0, at);
      this.metaRaw = this.buffer.slice(at + META_MARKER.length);
      this.buffer = "";
      this.inMeta = true;
      return visible;
    }
    // Keep back anything that could be the start of the marker.
    let keep = 0;
    for (let n = Math.min(META_MARKER.length - 1, this.buffer.length); n > 0; n--) {
      if (META_MARKER.startsWith(this.buffer.slice(-n))) {
        keep = n;
        break;
      }
    }
    const visible = this.buffer.slice(0, this.buffer.length - keep);
    this.buffer = this.buffer.slice(this.buffer.length - keep);
    return visible;
  }

  /** Call once at the end. Returns any text still held back, and the parsed META. */
  finish(links?: PublicLinks): { rest: string; meta: ReplyMeta } {
    let rest = this.inMeta ? "" : this.buffer;
    if (!this.started) {
      // No reply marker at all: show what was written rather than nothing.
      const at = this.pre.indexOf(META_MARKER);
      rest = at === -1 ? this.pre : this.pre.slice(0, at);
      if (at !== -1) this.metaRaw = this.pre.slice(at + META_MARKER.length);
      this.pre = "";
    }
    this.buffer = "";
    return { rest, meta: parseMeta(this.metaRaw, links) };
  }
}

/** Splits a complete reply (used by the language test script). */
export function splitReply(full: string): { text: string; meta: ReplyMeta } {
  const s = new MetaSplitter();
  const first = s.push(full);
  const { rest, meta } = s.finish();
  return { text: (first + rest).trim(), meta };
}

/** A safe, user-facing message for each kind of API failure. Details go to the server log only. */
export function describeError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return "The assistant is not set up correctly yet. Please try again later.";
  }
  if (err instanceof Anthropic.RateLimitError) {
    return "Many people are asking questions right now. Please try again in a minute.";
  }
  if (err instanceof Anthropic.BadRequestError) {
    return "Sorry, I could not read that message or file. Please try again, or send a smaller file.";
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return "The connection dropped. Please check your internet and try again.";
  }
  if (err instanceof Anthropic.APIError) {
    return "Something went wrong on our side. Please try again in a moment.";
  }
  return "Something went wrong. Please try again.";
}
