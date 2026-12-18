// Site's own visitor behaviour tracking. Sends small events to /api/behavior. No cookies: the session id lives in this tab only.
type Kind = "view" | "pick" | "open" | "click" | "time";

let fallbackSession = "";
function sessionId() {
  try {
    let id = window.sessionStorage.getItem("safar-session");
    if (!id || !/^[a-z0-9]{8,40}$/.test(id)) {
      id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      window.sessionStorage.setItem("safar-session", id);
    }
    return id;
  } catch {
    if (!fallbackSession) fallbackSession = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    return fallbackSession;
  }
}

function post(body: Record<string, unknown>) {
  fetch("/api/behavior", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session: sessionId(), ...body }) }).catch(() => {});
}

export function track(kind: Kind, name: string, value?: number) {
  if (typeof window === "undefined") return;
  post({ kind, name: name.slice(0, 120), ...(value !== undefined ? { value } : {}) });
}

// Numbers in the path are grouped (/works/12 -> /works/:id) so the list stays readable.
const pageName = (path: string) => path.split("?")[0].replace(/\/\d+(?=\/|$)/g, "/:id") || "/";

// Name of what was tapped: a data-track label, the aria label, title, image text, or visible text, looking up through its parents.
// Never typed values; a tap on plain artwork falls back to the nearest named parent.
function elementLabel(target: Element | null) {
  let el: Element | null = target;
  for (let depth = 0; el && depth < 5; depth += 1, el = el.parentElement) {
    const explicit = el.getAttribute("data-track") || el.getAttribute("aria-label") || el.getAttribute("title");
    if (explicit) return explicit.replace(/\s+/g, " ").trim().slice(0, 80);
    if (el.tagName === "IMG" && el.getAttribute("alt")) return (el.getAttribute("alt") || "").slice(0, 80);
    if (el.tagName === "A" || el.tagName === "BUTTON") break;
  }
  const clickable = target?.closest("a, button, [role='button'], label, summary");
  const text = clickable ? (clickable as HTMLElement).innerText || clickable.textContent || "" : "";
  if (text.trim()) return text.replace(/\s+/g, " ").trim().slice(0, 80);
  return (target?.tagName || "عنصر").toLowerCase();
}

let current: { name: string; started: number } | null = null;

function flushTime() {
  if (current && current.started) {
    const ms = Date.now() - current.started;
    if (ms >= 1000 && ms < 3600000) track("time", current.name, ms);
  }
  if (current) current.started = 0;
}

export function trackView(path: string) {
  flushTime();
  const name = pageName(path);
  current = { name, started: Date.now() };
  track("view", name);
}

if (typeof document !== "undefined") {
  // Every tap on the site: which page, what was tapped, and where on the page (as a share of the page size).
  document.addEventListener("click", (event) => {
    const page = pageName(window.location.pathname);
    if (page.startsWith("/admin")) return;
    const target = event.target as Element | null;
    if (target?.closest("[data-nostat]")) return;
    const root = document.documentElement;
    const width = Math.max(root.scrollWidth, 1);
    const height = Math.max(root.scrollHeight, 100);
    const x = Math.min(1000, Math.max(0, Math.round((event.pageX / width) * 1000)));
    const y = Math.min(1000, Math.max(0, Math.round((event.pageY / height) * 1000)));
    post({ kind: "tap", name: page, label: elementLabel(target), x, y, pageHeight: Math.min(50000, Math.round(height)) });
  }, true);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushTime();
    else if (current && !current.started) current.started = Date.now();
  });
}
