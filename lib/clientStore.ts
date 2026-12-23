// Browser-only helpers: anonymous device ID and chat history in localStorage.
import type { ReplyMeta } from "./types";

export interface StoredAttachment {
  name: string;
  mediaType: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: StoredAttachment[];
  meta?: ReplyMeta;
  feedback?: "up" | "down";
  error?: boolean;
}

export interface Chat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

const DEVICE_KEY = "niat-bootcamp:device-id";
const chatsKey = (deviceId: string) => `niat-bootcamp:chats:${deviceId}`;
const MAX_CHATS = 50;

export function uuid(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  // Older browsers on plain http.
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
  );
}

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = uuid();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    // Private mode with storage blocked: a fresh ID for this visit only.
    return uuid();
  }
}

export function loadChats(deviceId: string): Chat[] {
  try {
    const raw = localStorage.getItem(chatsKey(deviceId));
    const list = raw ? (JSON.parse(raw) as Chat[]) : [];
    return Array.isArray(list) ? list.filter((c) => c && Array.isArray(c.messages)) : [];
  } catch {
    return [];
  }
}

export function saveChats(deviceId: string, chats: Chat[]): void {
  let list = [...chats].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CHATS);
  // If the browser's storage is full, drop the oldest chats until it fits.
  while (true) {
    try {
      localStorage.setItem(chatsKey(deviceId), JSON.stringify(list));
      return;
    } catch {
      if (list.length <= 1) return;
      list = list.slice(0, -1);
    }
  }
}

/** A chat title made from the first question. */
export function titleFrom(text: string, fallback = "New chat"): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  const chars = Array.from(clean);
  return chars.length <= 42 ? clean : chars.slice(0, 40).join("").trimEnd() + "…";
}

// Daily message count, kept in the browser so a student at the cap is stopped before a request is sent.
const dailyKey = (deviceId: string) => `niat-bootcamp:daily:${deviceId}`;
const today = () => new Date().toLocaleDateString("en-CA");

export function messagesSentToday(deviceId: string): number {
  try {
    const saved = JSON.parse(localStorage.getItem(dailyKey(deviceId)) ?? "null") as { day?: string; count?: number } | null;
    return saved?.day === today() && typeof saved.count === "number" ? saved.count : 0;
  } catch {
    return 0;
  }
}

export function countMessageSent(deviceId: string): void {
  try {
    localStorage.setItem(dailyKey(deviceId), JSON.stringify({ day: today(), count: messagesSentToday(deviceId) + 1 }));
  } catch {
    // Storage is full or blocked: the server still enforces the cap.
  }
}
