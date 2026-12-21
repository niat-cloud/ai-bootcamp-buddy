// Types shared by the server and the browser.

export type ActionId = "register" | "join_session" | "website" | "apply_niat" | "whatsapp" | "support";

export type ReplyStatus = "answered" | "unanswered" | "off_topic" | "chat";

export interface ReplyMeta {
  /** Language of the reply, in English, e.g. "Hindi". */
  lang: string;
  /** Script of the reply, e.g. "Latin", "Devanagari". */
  script: string;
  /** True when the reply mixes the language with English (Hinglish, Tanglish...). */
  mixed: boolean;
  status: ReplyStatus;
  /** The session day the user asked about ("Saturday", "Sunday"), or "" when not known. */
  day?: string;
  /** The session language the user said they want to attend ("Hindi", "Telugu"...), or "" when not known. */
  sessionLang?: string;
  actions: ActionId[];
  followups: string[];
}

export interface PublicLinks {
  supportEmail: string;
  /** The official support form. Shown by the "support" button when set. */
  supportForm: { label: string; url: string };
  website: { label: string; url: string };
  registration: { label: string; url: string };
  /** Joining links for the live sessions: day -> session language -> link, e.g. { Sunday: { Hindi: "https://..." } }. */
  sessions: { byDay: Record<string, Record<string, string>>; times: Record<string, string>; languages: string[] };
  /** The page that leads to the WhatsApp channels / community. */
  whatsapp: { label: string; url: string; states: string[]; otherStates: string };
  niatApplication: { label: string; url: string };
}

export interface AttachmentPayload {
  name: string;
  mediaType: string;
  /** Base64 without the data: prefix. */
  data: string;
}

export interface ChatRequestBody {
  deviceId: string;
  chatId?: string;
  messages: { role: "user" | "assistant"; content: string }[];
  attachments?: AttachmentPayload[];
}

/** One line of the NDJSON stream returned by /api/chat. */
export type StreamEvent =
  | { t: "delta"; v: string }
  | { t: "meta"; v: ReplyMeta }
  | { t: "error"; v: string };

export const LIMITS = {
  maxFiles: 3,
  maxFileBytes: 5 * 1024 * 1024,
  /** Vercel rejects request bodies over 4.5 MB, so the files of one message must fit in this (base64). */
  maxTotalBase64: 4_000_000,
  maxMessageChars: 2000,
  maxHistoryMessages: 16,
  allowedTypes: ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"],
} as const;
