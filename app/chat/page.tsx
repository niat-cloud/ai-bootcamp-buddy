import { ChatApp } from "@/components/ChatApp";
import { loadLinks } from "@/lib/knowledge";

/** The full-page chat, with the chat history sidebar. */
export default function Chat() {
  // Links and the support email are public information, so they can be passed to the browser.
  return <ChatApp links={loadLinks()} />;
}
