/*!
 * NIAT AI Bootcamp Assistant: website chat widget.
 *
 * Add this one line before </body> on any page:
 *   <script src="https://YOUR-APP.vercel.app/widget.js" async></script>
 *
 * It adds a floating button at the bottom-right corner. Tapping it opens the chat in a panel
 * (full screen on phones). The chat itself loads only when the visitor opens it, so the widget
 * adds almost nothing to the page's loading time.
 *
 * Optional attributes on the script tag:
 *   data-label="Ask a question"   text on the button
 *   data-greeting="..."           the small greeting bubble ("" turns it off)
 *   data-position="left"          put the widget at the bottom-left instead
 */
(function () {
  if (window.__niatChatWidget) return;
  window.__niatChatWidget = true;

  var script = document.currentScript;
  var base = new URL(script && script.src ? script.src : window.location.href).origin;
  var data = (script && script.dataset) || {};
  var label = data.label || "Ask a question";
  var greeting = data.greeting === undefined ? "Hi! Any questions about the AI Bootcamp?" : data.greeting;
  var side = data.position === "left" ? "left" : "right";

  var BOT =
    '<svg viewBox="14 0 92 78" width="38" height="32" aria-hidden="true">' +
    '<line x1="60" y1="11" x2="60" y2="22" stroke="#6f1f1a" stroke-width="3" stroke-linecap="round"/>' +
    '<circle cx="60" cy="8" r="5" fill="#f2a541"/>' +
    '<rect x="17" y="38" width="9" height="18" rx="4.5" fill="#6f1f1a"/>' +
    '<rect x="94" y="38" width="9" height="18" rx="4.5" fill="#6f1f1a"/>' +
    '<rect x="24" y="20" width="72" height="54" rx="20" fill="#8c2822"/>' +
    '<rect x="32" y="28" width="56" height="38" rx="14" fill="#fbeee4"/>' +
    '<g class="eyes"><ellipse cx="48" cy="44" rx="4.5" ry="5.5" fill="#1f2a44"/>' +
    '<ellipse cx="72" cy="44" rx="4.5" ry="5.5" fill="#1f2a44"/>' +
    '<circle cx="49.5" cy="42" r="1.5" fill="#fff"/><circle cx="73.5" cy="42" r="1.5" fill="#fff"/></g>' +
    '<circle cx="40" cy="54" r="3" fill="#f3b6a0"/><circle cx="80" cy="54" r="3" fill="#f3b6a0"/>' +
    '<path d="M51 54 Q60 62 69 54" stroke="#1f2a44" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
    "</svg>";

  var CSS =
    ":host{all:initial}" +
    "*{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}" +
    ".wrap{position:fixed;bottom:20px;" + side + ":20px;z-index:2147483000;display:flex;flex-direction:column;align-items:" +
    (side === "left" ? "flex-start" : "flex-end") + ";gap:10px}" +
    ".launcher{display:flex;align-items:center;gap:10px;height:60px;padding:0 20px 0 8px;border:0;border-radius:999px;" +
    "background:#8c2822;color:#fff;font-size:16px;font-weight:600;cursor:pointer;" +
    "box-shadow:0 6px 20px rgba(0,0,0,.28);transition:transform .15s ease,background .15s ease}" +
    ".launcher:hover{background:#6f1f1a;transform:translateY(-2px)}" +
    ".launcher:focus-visible,.x:focus-visible{outline:3px solid #f2a541;outline-offset:3px}" +
    ".face{display:flex;align-items:center;justify-content:center;width:46px;height:46px;border-radius:50%;background:#fff;" +
    "animation:bob 3s ease-in-out infinite}" +
    ".eyes{transform-box:fill-box;transform-origin:center;animation:blink 4.2s infinite}" +
    ".bubble{position:relative;max-width:250px;padding:12px 34px 12px 14px;border-radius:16px;background:#fff;color:#1f2a44;" +
    "font-size:14.5px;line-height:1.4;box-shadow:0 6px 20px rgba(0,0,0,.22);cursor:pointer;animation:pop .25s ease-out}" +
    ".x{position:absolute;top:4px;right:4px;width:28px;height:28px;border:0;border-radius:50%;background:transparent;" +
    "color:#6a6672;font-size:18px;line-height:1;cursor:pointer}" +
    ".x:hover{background:#fbeee4}" +
    ".panel{position:fixed;bottom:92px;" + side + ":20px;z-index:2147483001;width:400px;height:640px;" +
    "max-width:calc(100vw - 40px);max-height:calc(100vh - 112px);max-height:calc(100dvh - 112px);border-radius:20px;overflow:hidden;" +
    "background:#fffcf8;box-shadow:0 12px 40px rgba(0,0,0,.35);opacity:0;transform:translateY(12px) scale(.98);" +
    "pointer-events:none;transition:opacity .18s ease,transform .18s ease}" +
    ".panel.open{opacity:1;transform:none;pointer-events:auto}" +
    ".panel iframe{width:100%;height:100%;border:0;display:block}" +
    "@media (max-width:640px){" +
    ".panel{inset:0;width:100%;height:100%;max-width:none;max-height:none;border-radius:0}" +
    ".wrap{bottom:16px;" + side + ":16px}" +
    ".wrap.hidden{display:none}" +
    ".launcher{height:56px;font-size:15px;padding-right:16px}.face{width:42px;height:42px}}" +
    "@keyframes bob{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-3px) rotate(-4deg)}}" +
    "@keyframes blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}" +
    "@keyframes pop{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}" +
    "@media (prefers-reduced-motion:reduce){.face,.eyes,.bubble{animation:none}.panel,.launcher{transition:none}}";

  function init() {
    var host = document.createElement("div");
    host.id = "niat-chat-widget";
    var root = host.attachShadow({ mode: "open" });

    var style = document.createElement("style");
    style.textContent = CSS;
    root.appendChild(style);

    var panel = document.createElement("div");
    panel.className = "panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "NIAT AI Bootcamp Assistant chat");
    root.appendChild(panel);

    var wrap = document.createElement("div");
    wrap.className = "wrap";
    root.appendChild(wrap);

    var bubble = null;
    var seenKey = "niat-chat-widget:greeted";
    function dismissBubble() {
      if (bubble) {
        bubble.remove();
        bubble = null;
      }
      try {
        sessionStorage.setItem(seenKey, "1");
      } catch {}
    }

    var launcher = document.createElement("button");
    launcher.className = "launcher";
    launcher.type = "button";
    launcher.setAttribute("aria-expanded", "false");
    launcher.innerHTML = '<span class="face">' + BOT + "</span><span></span>";
    launcher.lastChild.textContent = label;
    wrap.appendChild(launcher);

    var frame = null;
    var open = false;
    function setOpen(next) {
      open = next;
      if (open && !frame) {
        // The chat loads the first time it is opened, not with the page.
        frame = document.createElement("iframe");
        frame.src = base + "/embed";
        frame.title = "NIAT AI Bootcamp Assistant";
        frame.allow = "clipboard-write";
        panel.appendChild(frame);
      }
      panel.classList.toggle("open", open);
      wrap.classList.toggle("hidden", open); // on phones the chat is full screen, so hide the button
      launcher.setAttribute("aria-expanded", String(open));
      launcher.lastChild.textContent = open ? "Close chat" : label;
      if (open) dismissBubble();
      else launcher.focus();
    }

    launcher.addEventListener("click", function () {
      setOpen(!open);
    });
    window.addEventListener("message", function (e) {
      if (e.origin === base && e.data && e.data.type === "niat-chat:close") setOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && open) setOpen(false);
    });

    // A small greeting, once per visit, a few seconds after the page loads.
    var greeted = false;
    try {
      greeted = sessionStorage.getItem(seenKey) === "1";
    } catch {}
    if (greeting && !greeted) {
      setTimeout(function () {
        if (open) return;
        bubble = document.createElement("div");
        bubble.className = "bubble";
        bubble.textContent = greeting;
        var x = document.createElement("button");
        x.className = "x";
        x.type = "button";
        x.setAttribute("aria-label", "Dismiss");
        x.textContent = "×";
        x.addEventListener("click", function (e) {
          e.stopPropagation();
          dismissBubble();
        });
        bubble.appendChild(x);
        bubble.addEventListener("click", function () {
          setOpen(true);
        });
        wrap.insertBefore(bubble, launcher);
      }, 3500);
    }

    document.body.appendChild(host);
  }

  if (document.body) init();
  else document.addEventListener("DOMContentLoaded", init);
})();
