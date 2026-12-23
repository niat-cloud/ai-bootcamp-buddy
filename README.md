# NIAT AI Bootcamp Assistant

A public web chatbot that answers questions about the NIAT AI Bootcamp, only from the files in the `knowledge/` folder. It replies in the language and script the user writes in (English, Hindi, Marathi, Telugu, Tamil, Kannada, Malayalam, Spanish and others, in native script or typed in English letters).

Built with Next.js (App Router), TypeScript, Tailwind CSS and the Claude API.

**Status: demo (phase 1).** The chat, language handling, chat history, attachments and knowledge-base answering are built. Admin upload, logging of unanswered questions and analytics come in phase 2, after the demo is approved.

## Folder structure

```
knowledge/                 The bot's only source of facts. Edit these to change answers.
  01-knowledge-base.md       Bootcamp facts, one heading per topic
  02-faqs.md                 The 50 FAQs
  links.json                 Support email, registration link, NIAT application link
app/
  page.tsx                   Home page: a simple page with the chat widget at the bottom-right
  chat/page.tsx              The full-page chat with the history sidebar (/chat)
  layout.tsx, globals.css    Font, colours, base styles
  api/chat/route.ts          Chat API: checks the request, rate-limits, streams Claude's reply
components/
  ChatApp.tsx                Main screen: header, welcome screen, messages, sending
  Sidebar.tsx                Chat history (a drawer on mobile): open, rename, delete, new chat
  MessageBubble.tsx          One message: markdown, buttons, copy, thumbs, follow-up chips
  Composer.tsx               Message box, file attachments and preview chips
  Markdown.tsx, Icons.tsx
lib/
  prompt.ts                  The system prompt: answering rules and language rules
  chat.ts                    Builds the Claude request (model, prompt caching), reads the reply
  knowledge.ts               Loads knowledge/*.md, *.txt and links.json
  rateLimit.ts               30 messages per 10 minutes per IP and per device; 25 messages a day per device (lib/limits.ts)
  clientStore.ts             Device ID and chat history in the browser's localStorage
  clientFiles.ts             Attachment checks and photo compression
  types.ts                   Shared types and limits
tests/language-tests.json    55 language test questions with the expected language and script
scripts/run-language-tests.ts  Runs them and prints a pass/fail table
public/widget.js             The website widget: floating button + chat panel (see "Add the chat to your website")
public/widget-demo.html      A dark test page that shows the widget
app/embed/page.tsx           The chat as shown inside the widget
public/logo.png              Placeholder logo. Replace with the NIAT logo (square, 256 px or larger).
```

## Run it on your computer

1. Install Node.js 20 or newer.
2. In this folder, run `npm install`.
3. Copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY`.
4. Run `npm run dev` and open http://localhost:3000.

## Environment variables

| Variable | Required | Default | What it does |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | none | Your Claude API key. Used only on the server; it is never sent to the browser. |
| `CLAUDE_MODEL` | No | `claude-haiku-5-5` | The chat model. Set `claude-sonnet-5-5` for a stronger, more expensive model. |
| `CLAUDE_EFFORT` | No | `medium` | How much the model thinks before replying (`low`, `medium`, `high`). Medium passed all 55 language tests on Haiku; low was faster but got 2 to 4 wrong per run. |
| `SUPPORT_EMAIL` | No | value in `knowledge/links.json` | The address in the fallback message and the "Talk to our team" button. |
| `SUPPORT_FORM_URL` | No | value in `knowledge/links.json` | The official support form. The bot sends users there when it cannot answer, and for a lost WhatsApp community invite. |
| `REGISTRATION_URL` | No | value in `knowledge/links.json` | The bootcamp registration link behind the "Register" button. |
| `NIAT_APPLICATION_URL` | No | value in `knowledge/links.json` | The NIAT application link behind the "Apply to NIAT" button. |
| `RATE_LIMIT_MAX` | No | `30` | Messages allowed per IP address and per device in one window. |
| `RATE_LIMIT_WINDOW_MINUTES` | No | `10` | Length of the rate-limit window. |
| `LANG_TEST_JUDGE_MODEL` | No | `claude-sonnet-5-5` | Used only by `npm run test:lang` to identify the reply language. |

If the support email or registration link is empty, the bot hides that button and does not invent a link.

## Deploy to Vercel

1. Put this folder in a GitHub repository:
   ```bash
   git add -A
   git commit -m "NIAT AI Bootcamp Assistant"
   git remote add origin https://github.com/<your-account>/<your-repo>.git
   git push -u origin main
   ```
2. Go to https://vercel.com/new, sign in, and import the repository. Vercel detects Next.js; keep the default build settings.
3. Open **Environment Variables** and add `ANTHROPIC_API_KEY`. Add any optional variables from the table above.
4. Click **Deploy**. Vercel gives you a public link such as `https://<project>.vercel.app`.
5. Open the link on a phone and ask a question to check it.

To deploy from the terminal instead: `npm i -g vercel`, then `vercel` (first deploy), `vercel env add ANTHROPIC_API_KEY production`, and `vercel --prod`.

After you change an environment variable in Vercel, redeploy (**Deployments → ⋯ → Redeploy**) so it takes effect.

## Add the chat to your website

Paste this one line just before `</body>` on any page of your site (use your own Vercel address):

```html
<script src="https://ai-bootcamp-buddy.vercel.app/widget.js" async></script>
```

It adds a floating button with the robot at the bottom-right corner. Tapping it opens the chat in a panel on computers and full screen on phones. The chat loads only when a visitor opens it, so the page's loading speed is not affected.

Optional settings, added to the same tag:

| Attribute | Example | What it does |
|---|---|---|
| `data-label` | `data-label="Chat with us"` | Text on the button. Default: "Ask a question". |
| `data-greeting` | `data-greeting=""` | The small greeting bubble shown once per visit. An empty value turns it off. |
| `data-position` | `data-position="left"` | Puts the widget at the bottom-left. |

To preview it on a dark test page, open `/widget-demo.html` on your deployment. The widget's code is `public/widget.js`; the chat it shows is the `/embed` page.

## Update the knowledge base

1. Edit the files in `knowledge/`, or add a new `.md` or `.txt` file. Every `.md` and `.txt` file in that folder is loaded, in file-name order.
2. Put links and the support email in `knowledge/links.json`: the official website, the registration form, the NIAT application link, and the live-session joining links under `sessions.byDay` (one block per day, one link per session language). The bot never shows every joining link at once: it first asks which session language the user wants to attend, then shows only that one link. If more than one day has links, it also asks which day they registered for. `sessions.times` holds the start time for each day (for example `"Sunday": "11:00 AM"`), which the bot states along with the joining link. `whatsapp` is the page with the WhatsApp channels, shown as a button when someone asks for the WhatsApp link. `supportForm` is the official support form: the bot points users to it when it cannot answer, and for a lost WhatsApp community invite.
3. Commit and push. Vercel redeploys in about a minute and the bot uses the new content.

Write facts plainly, one topic per heading. The bot states only what these files say; anything missing gets the fallback message ("please write to us at …").

Phase 2 adds an `/admin` page to upload FAQ files without a redeploy.

## Language tests

```bash
npm run test:lang          # all 55 tests
npm run test:lang -- mr-   # only tests whose id starts with "mr-"
```

Each question is sent through the real prompt. The reply's script is measured from its letters, and its language is identified by a separate Claude call. The table (question, expected, actual, pass/fail) is printed and saved, with every reply, to `tests/language-test-results.md`. This uses your API key and costs a few cents.

## Good to know

- **Chat history lives in the browser.** Each browser gets an anonymous device ID, and chats are saved in that browser's localStorage. Clearing browser data, or using another phone or browser, shows an empty history. Nothing about past chats is stored on the server.
- **Attachments.** Images (JPG, PNG, WebP, GIF) and PDFs, up to 3 files per message and 5 MB per file. Photos are compressed in the browser before upload. Vercel limits a request to 4.5 MB, so the files in one message must total about 3 MB after compression; a larger PDF is rejected with a clear message. Phase 2 can lift this with Vercel Blob uploads.
- **Attachments are not kept.** A file is sent with its own message only. Later messages in the chat see the file's name, not its contents.
- **Rate limit.** Counted in server memory, per IP address and per device. On Vercel each server instance counts separately, so it is a first line of defence; phase 2 moves the counters to Vercel KV for an exact limit.
- **Prompt caching.** The rules and the knowledge base are sent as a cached prefix, so repeat requests within 5 minutes pay about a tenth of the input price for them. The server log shows `cache_read` on each request.
- **Thumbs up/down** are saved in the browser for now. Phase 2 logs them for review.
