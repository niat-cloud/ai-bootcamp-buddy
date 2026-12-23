import { buildRequest, describeError, getClient, MetaSplitter, normaliseTurns, type ChatTurn } from "@/lib/chat";
import { loadLinks } from "@/lib/knowledge";
import { checkLimits, DAY_MS, rateLimitConfig } from "@/lib/rateLimit";
import { DAILY_CAP_MESSAGE, DAILY_MESSAGE_CAP } from "@/lib/limits";
import { LIMITS, type AttachmentPayload, type ChatRequestBody, type StreamEvent } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const json = (status: number, error: string, headers?: Record<string, string>) =>
  Response.json({ error }, { status, headers });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readAttachments(input: unknown): AttachmentPayload[] | string {
  if (input === undefined) return [];
  if (!Array.isArray(input)) return "Invalid attachments.";
  if (input.length > LIMITS.maxFiles) return `You can attach up to ${LIMITS.maxFiles} files per message.`;
  const out: AttachmentPayload[] = [];
  for (const a of input) {
    if (!a || typeof a.data !== "string" || typeof a.mediaType !== "string") return "Invalid attachment.";
    if (!(LIMITS.allowedTypes as readonly string[]).includes(a.mediaType)) return "Only images and PDF files can be attached.";
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(a.data)) return "Invalid attachment.";
    if ((a.data.length * 3) / 4 > LIMITS.maxFileBytes) return "Each file must be 5 MB or smaller.";
    out.push({ name: String(a.name ?? "file").slice(0, 120), mediaType: a.mediaType, data: a.data });
  }
  return out;
}

export async function POST(req: Request) {
  let body: ChatRequestBody;
  try {
    body = (await req.json()) as ChatRequestBody;
  } catch {
    return json(400, "Invalid request.");
  }

  const deviceId = typeof body.deviceId === "string" && UUID.test(body.deviceId) ? body.deviceId : "";
  if (!deviceId) return json(400, "Invalid request.");

  if (!Array.isArray(body.messages) || body.messages.length === 0) return json(400, "Invalid request.");
  const turns: ChatTurn[] = [];
  for (const m of body.messages.slice(-40)) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") {
      return json(400, "Invalid request.");
    }
    turns.push({ role: m.role, content: m.content });
  }
  const lastTurn = turns[turns.length - 1];
  if (lastTurn.role !== "user") return json(400, "Invalid request.");
  if (lastTurn.content.length > LIMITS.maxMessageChars) {
    return json(400, `Please keep your message under ${LIMITS.maxMessageChars} characters.`);
  }

  const attachments = readAttachments(body.attachments);
  if (typeof attachments === "string") return json(400, attachments);
  if (!lastTurn.content.trim()) {
    if (attachments.length === 0) return json(400, "Please type a question.");
    lastTurn.content = "(The user sent the attached file without typing a message.)";
  }

  // Two limits: a short burst limit per IP address and per device, and a daily cap per device.
  // The daily cap is per device only, because many students share one IP address (college Wi-Fi, mobile networks).
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const burst = rateLimitConfig();
  const blocked = checkLimits([
    { key: `ip:${ip}`, ...burst },
    { key: `device:${deviceId}`, ...burst },
    { key: `day:${deviceId}`, max: DAILY_MESSAGE_CAP, windowMs: DAY_MS },
  ]);
  if (blocked) {
    const daily = blocked.limit.key.startsWith("day:");
    return json(429, daily ? DAILY_CAP_MESSAGE : "You have sent a lot of messages. Please wait a few minutes and try again.", {
      "Retry-After": String(blocked.retryAfter),
    });
  }

  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    console.error("[chat] ANTHROPIC_API_KEY is not set");
    return json(503, "The assistant is not set up yet. Please try again later.");
  }

  const links = loadLinks();
  const params = buildRequest(normaliseTurns(turns), attachments);
  const encoder = new TextEncoder();
  const abort = new AbortController();
  req.signal.addEventListener("abort", () => abort.abort());

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: StreamEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      const splitter = new MetaSplitter();
      try {
        const claude = getClient().messages.stream(params, { signal: abort.signal });
        claude.on("text", (delta) => {
          const visible = splitter.push(delta);
          if (visible) send({ t: "delta", v: visible });
        });
        const final = await claude.finalMessage();
        const { rest, meta } = splitter.finish(links);
        if (rest) send({ t: "delta", v: rest });

        if (final.stop_reason === "refusal") {
          // The safety system declined this request. Show the normal fallback instead of a blank reply.
          meta.status = "unanswered";
          meta.followups = [];
          meta.actions = links.supportEmail || links.supportForm.url ? ["support"] : [];
          send({
            t: "delta",
            v: links.supportEmail
              ? `Sorry, I can't help with that. For this, please write to us at ${links.supportEmail} and our team will help you.`
              : "Sorry, I can't help with that. I can answer questions about the NIAT AI Bootcamp.",
          });
        }
        send({ t: "meta", v: meta });

        const u = final.usage;
        console.log(
          `[chat] model=${final.model} in=${u.input_tokens} cache_read=${u.cache_read_input_tokens ?? 0} cache_write=${u.cache_creation_input_tokens ?? 0} out=${u.output_tokens} status=${meta.status} lang=${meta.lang}/${meta.script}`,
        );
      } catch (err) {
        if (!abort.signal.aborted) {
          console.error("[chat] request failed:", err);
          send({ t: "error", v: describeError(err) });
        }
      } finally {
        controller.close();
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
