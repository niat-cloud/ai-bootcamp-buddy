import { ChatApp } from "@/components/ChatApp";
import { loadLinks } from "@/lib/knowledge";

export default function Home() {
  // Links and the support email are public information, so they can be passed to the browser.
  return <ChatApp links={loadLinks()} />;
}
