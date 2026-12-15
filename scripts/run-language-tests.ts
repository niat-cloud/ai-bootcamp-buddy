/**
 * Language test: sends every question in tests/language-tests.json through the real system prompt
 * and checks that the reply comes back in the expected language and script.
 *
 *   npm run test:lang
 *
 * Needs ANTHROPIC_API_KEY (read from .env.local or the environment).
 * - The script of the reply is measured from its Unicode letters.
 * - The language of the reply is identified by a second, independent Claude call (the "judge").
 * Results are printed as a table and saved to tests/language-test-results.md.
 */
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { buildRequest, getClient, getModel, normaliseTurns, splitReply, type ChatTurn } from "../lib/chat";

interface TestCase {
  id: string;
  group: string;
  question: string;
  expectedLanguage: string;
  expectedScript: string;
  mixed?: boolean;
  history?: ChatTurn[];
}

interface Result extends TestCase {
  reply: string;
  actualLanguage: string;
  actualScript: string;
  pass: boolean;
  error?: string;
}

const JUDGE_MODEL = process.env.LANG_TEST_JUDGE_MODEL?.trim() || "claude-sonnet-5-5";
const CONCURRENCY = 4;

const SCRIPTS: [string, RegExp][] = [
  ["Devanagari", /\p{Script=Devanagari}/u],
  ["Telugu", /\p{Script=Telugu}/u],
  ["Tamil", /\p{Script=Tamil}/u],
  ["Kannada", /\p{Script=Kannada}/u],
  ["Malayalam", /\p{Script=Malayalam}/u],
  ["Bengali", /\p{Script=Bengali}/u],
  ["Gujarati", /\p{Script=Gujarati}/u],
  ["Gurmukhi", /\p{Script=Gurmukhi}/u],
  ["Arabic", /\p{Script=Arabic}/u],
  ["Latin", /\p{Script=Latin}/u],
];

/** The script most of the reply is written in. Brand names stay in Latin, so a native script wins from 35%. */
function detectScript(text: string): string {
  const counts = new Map<string, number>();
  let letters = 0;
  for (const ch of text) {
    const hit = SCRIPTS.find(([, re]) => re.test(ch));
    if (!hit) continue;
    letters++;
    counts.set(hit[0], (counts.get(hit[0]) ?? 0) + 1);
  }
  if (letters === 0) return "None";
  const native = [...counts].filter(([name]) => name !== "Latin").sort((a, b) => b[1] - a[1])[0];
  if (native && native[1] / letters >= 0.35) return native[0];
  return "Latin";
}

async function judgeLanguage(client: Anthropic, reply: string): Promise<string> {
  const res = await client.messages.create({
    model: JUDGE_MODEL,
    max_tokens: 2000,
    output_config: { effort: "low" },
    system:
      'You identify the language a chat reply is written in. The reply may be in a native script or typed in Latin letters (Romanized). Brand names and common English loan words (NIAT, AI Bootcamp, certificate, session, project, link) appear in every language, so ignore them and judge by the grammar and everyday words. If an Indian language is mixed with English (Hinglish, Tanglish and so on), name the Indian language. Answer with one line of JSON only: {"language":"<English name of the language>"}',
    messages: [{ role: "user", content: `Reply to classify:\n\n${reply}` }],
  });
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return "Unknown";
  try {
    return String((JSON.parse(match[0]) as { language?: string }).language ?? "Unknown");
  } catch {
    return "Unknown";
  }
}

async function runOne(client: Anthropic, t: TestCase): Promise<Result> {
  try {
    const turns = normaliseTurns([...(t.history ?? []), { role: "user", content: t.question }]);
    const message = await client.messages.stream(buildRequest(turns)).finalMessage();
    const full = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const { text } = splitReply(full);
    const actualScript = detectScript(text);
    const actualLanguage = await judgeLanguage(client, text);
    const pass =
      actualScript === t.expectedScript && actualLanguage.trim().toLowerCase() === t.expectedLanguage.toLowerCase();
    return { ...t, reply: text, actualLanguage, actualScript, pass };
  } catch (err) {
    const error = err instanceof Anthropic.APIError ? `${err.status ?? ""} ${err.message}` : String(err);
    return { ...t, reply: "", actualLanguage: "-", actualScript: "-", pass: false, error };
  }
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

async function main() {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    console.error("ANTHROPIC_API_KEY is not set. Add it to .env.local, then run `npm run test:lang` again.");
    process.exit(2);
  }
  const file = path.join(process.cwd(), "tests", "language-tests.json");
  let tests = JSON.parse(fs.readFileSync(file, "utf8")) as TestCase[];
  const only = process.argv[2];
  if (only) tests = tests.filter((t) => t.id.startsWith(only));

  const client = getClient();
  console.error(`Running ${tests.length} language tests. Chat model: ${getModel()}. Judge model: ${JUDGE_MODEL}.`);

  const results: Result[] = new Array(tests.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < tests.length) {
        const i = next++;
        results[i] = await runOne(client, tests[i]);
        console.error(`${results[i].pass ? "PASS" : "FAIL"}  ${tests[i].id}`);
      }
    }),
  );

  const passed = results.filter((r) => r.pass).length;
  const lines = [
    `# Language test results`,
    ``,
    `- Chat model: \`${getModel()}\`, judge model: \`${JUDGE_MODEL}\``,
    `- Result: **${passed} of ${results.length} passed**`,
    ``,
    `| # | Question | Expected language / script | Actual language / script | Result |`,
    `|---|---|---|---|---|`,
    ...results.map(
      (r, i) =>
        `| ${i + 1} | ${cell(r.question)} | ${r.expectedLanguage}${r.mixed ? " + English mix" : ""} / ${r.expectedScript} | ${r.error ? "error: " + cell(r.error) : `${r.actualLanguage} / ${r.actualScript}`} | ${r.pass ? "✅ Pass" : "❌ Fail"} |`,
    ),
    ``,
    `## Replies`,
    ``,
    ...results.flatMap((r, i) => [`**${i + 1}. ${cell(r.question)}** (${r.group})`, ``, r.reply || `_${r.error ?? "no reply"}_`, ``]),
  ];
  const out = lines.join("\n");
  fs.writeFileSync(path.join(process.cwd(), "tests", "language-test-results.md"), out);
  console.log(lines.slice(0, 7 + results.length).join("\n"));
  console.error(`\nSaved the full table and every reply to tests/language-test-results.md`);
  process.exit(passed === results.length ? 0 : 1);
}

void main();
