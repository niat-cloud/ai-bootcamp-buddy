import type { Metadata } from "next";
import { ChatApp } from "@/components/ChatApp";
import { loadLinks } from "@/lib/knowledge";

export const metadata: Metadata = {
  title: "NIAT AI Bootcamp Assistant",
  robots: { index: false },
};

/** The chat as shown inside the website widget (loaded in an iframe by /widget.js). */
export default function Embed() {
  return <ChatApp links={loadLinks()} embed />;
}
