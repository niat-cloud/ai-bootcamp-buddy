// Server-only: reads the /knowledge folder from disk.
import fs from "node:fs";
import path from "node:path";
import type { PublicLinks } from "./types";

const KNOWLEDGE_DIR = path.join(process.cwd(), "knowledge");

// Cached in production only. In development the files are re-read on every request, so edits to
// /knowledge show up without restarting the server.
const CACHE = process.env.NODE_ENV === "production";
let cachedText: string | null = null;
let cachedLinks: PublicLinks | null = null;

/**
 * Reads every .md / .txt file in /knowledge, in file-name order, into one string.
 * The order is fixed so the prompt stays byte-identical between requests (needed for prompt caching).
 */
export function loadKnowledgeText(): string {
  if (CACHE && cachedText !== null) return cachedText;
  const files = fs
    .readdirSync(KNOWLEDGE_DIR)
    .filter((f) => /\.(md|txt)$/i.test(f))
    .sort((a, b) => a.localeCompare(b, "en"));
  cachedText = files
    .map((f) => {
      const body = fs.readFileSync(path.join(KNOWLEDGE_DIR, f), "utf8").replace(/^﻿/, "").trim();
      return `<document name="${f}">\n${body}\n</document>`;
    })
    .join("\n\n");
  return cachedText;
}

const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const httpUrl = (v: unknown) => (/^https?:\/\//i.test(clean(v)) ? clean(v) : "");

/** Reads /knowledge/links.json. Environment variables win, so links can change without a code change. */
export function loadLinks(): PublicLinks {
  if (CACHE && cachedLinks) return cachedLinks;
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(fs.readFileSync(path.join(KNOWLEDGE_DIR, "links.json"), "utf8"));
  } catch {
    // No links file: every link stays empty and the matching buttons are hidden.
  }
  const reg = (raw.registration ?? {}) as Record<string, unknown>;
  const app = (raw.niatApplication ?? {}) as Record<string, unknown>;
  const web = (raw.website ?? {}) as Record<string, unknown>;
  const form = (raw.supportForm ?? {}) as Record<string, unknown>;
  const wa = (raw.whatsapp ?? {}) as Record<string, unknown>;
  const sessions = (raw.sessions ?? {}) as Record<string, unknown>;
  // Only days that have at least one valid link are kept.
  const byDay: Record<string, Record<string, string>> = {};
  for (const [day, langs] of Object.entries((sessions.byDay ?? {}) as Record<string, unknown>)) {
    const valid: Record<string, string> = {};
    for (const [lang, url] of Object.entries((langs ?? {}) as Record<string, unknown>)) {
      if (httpUrl(url)) valid[lang.trim()] = httpUrl(url);
    }
    if (Object.keys(valid).length > 0) byDay[day.trim()] = valid;
  }
  // Session start time per day, e.g. { Sunday: "11:00 AM" }. Only for days that have links.
  const times: Record<string, string> = {};
  for (const [day, time] of Object.entries((sessions.times ?? {}) as Record<string, unknown>)) {
    if (byDay[day.trim()] && clean(time)) times[day.trim()] = clean(time).slice(0, 40);
  }
  const list = (v: unknown) => (Array.isArray(v) ? v.map(clean).filter(Boolean).slice(0, 60) : []);
  // Every session language on offer: the listed ones plus any that has a link.
  const languages = [...new Set([...list(sessions.languages), ...Object.values(byDay).flatMap((l) => Object.keys(l))])];
  const email = clean(process.env.SUPPORT_EMAIL) || clean(raw.supportEmail);
  cachedLinks = {
    supportEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
    supportForm: {
      label: clean(form.label) || "Open the Bootcamp support form",
      url: httpUrl(process.env.SUPPORT_FORM_URL) || httpUrl(form.url),
    },
    registration: {
      label: clean(reg.label) || "Register for the AI Bootcamp",
      url: httpUrl(process.env.REGISTRATION_URL) || httpUrl(reg.url),
    },
    website: { label: clean(web.label) || "Visit the AI Bootcamp website", url: httpUrl(web.url) },
    sessions: { byDay, times, languages },
    whatsapp: {
      label: clean(wa.label) || "Find your WhatsApp community",
      url: httpUrl(process.env.WHATSAPP_URL) || httpUrl(wa.url),
      states: list(wa.states),
      otherStates: clean(wa.otherStates),
    },
    niatApplication: {
      label: clean(app.label) || "Apply for the NAT exam",
      url: httpUrl(process.env.NIAT_APPLICATION_URL) || httpUrl(app.url),
    },
  };
  return cachedLinks;
}
