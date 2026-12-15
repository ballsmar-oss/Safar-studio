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

export function track(kind: Kind, name: string, value?: number) {
  if (typeof window === "undefined") return;
  const body = JSON.stringify({ kind, name: name.slice(0, 120), session: sessionId(), ...(value !== undefined ? { value } : {}) });
  fetch("/api/behavior", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body }).catch(() => {});
}

// Numbers in the path are grouped (/works/12 -> /works/:id) so the list stays readable.
const pageName = (path: string) => path.split("?")[0].replace(/\/\d+(?=\/|$)/g, "/:id") || "/";

function post(body: Record<string, unknown>) {
  fetch("/api/behavior", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session: sessionId(), ...body }) }).catch(() => {});
}

// Heat map: where visitors click on the home page, as a share of the page size (0 to 1000).
if (typeof document !== "undefined") {
  document.addEventListener("click", (event) => {
    if (window.location.pathname !== "/") return;
    const root = document.documentElement;
    const width = Math.max(root.scrollWidth, 1);
    const height = Math.max(root.scrollHeight, 100);
    const x = Math.min(1000, Math.max(0, Math.round((event.pageX / width) * 1000)));
    const y = Math.min(1000, Math.max(0, Math.round((event.pageY / height) * 1000)));
    post({ kind: "heat", name: "/", x, y, pageHeight: Math.min(50000, Math.round(height)) });
  }, true);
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
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushTime();
    else if (current && !current.started) current.started = Date.now();
  });
}
