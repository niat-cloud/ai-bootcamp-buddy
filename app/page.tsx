import Image from "next/image";
import Link from "next/link";
import Script from "next/script";
import { BotMascot } from "@/components/Bot";

/**
 * Home page: a simple page with the chat widget at the bottom-right corner, the same way it
 * appears on the main website. The full-page chat is at /chat.
 */
export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col bg-paper">
      <header className="flex h-16 items-center border-b border-line bg-white px-4">
        <Image
          src="/logo.png"
          alt="NIAT: NxtWave of Innovation in Advanced Technologies"
          width={406}
          height={96}
          className="h-10 w-auto sm:h-11"
          priority
        />
      </header>

      <section className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 pb-28 pt-10 text-center">
        <BotMascot size={132} />
        <h1 className="mt-5 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          <span className="text-brand">AI Bootcamp</span> Assistant
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted sm:text-lg">
          Have a question about the NIAT AI Bootcamp? Tap <strong className="font-semibold text-ink">Ask a question</strong> at
          the bottom-right corner. You can write in your own language.
        </p>
        <p className="mt-2 text-sm text-muted" lang="mul">
          English · हिंदी · मराठी · తెలుగు · தமிழ் · ಕನ್ನಡ · മലയാളം · Español
        </p>
        <Link
          href="/chat"
          className="mt-7 rounded-xl border border-brand/50 bg-white px-5 py-3 text-[15px] font-semibold text-brand transition-colors hover:bg-cream"
        >
          Open the full-screen chat
        </Link>
      </section>

      {/* The same one-line widget that goes on the main website. */}
      <Script src="/widget.js" strategy="afterInteractive" />
    </main>
  );
}
