import { fetchEventSource } from "@microsoft/fetch-event-source";
export type Profile = {
  id: string;
  username: string;
  email: string | null;
  display_name: string;
  avatar: string;
  admin: boolean;
};
export function checkPassword(password: string, confirm: string) {
  const size = new TextEncoder().encode(password).length;
  if (size < 8 || size > 256) throw Error("Password must be 8–256 bytes");
  if (password !== confirm) throw Error("Passwords do not match");
}
export async function api(
  path: string,
  data?: object,
  method = data ? "POST" : "GET",
) {
  const r = await fetch(path, {
    method,
    headers: {
      "X-Masunq": "1",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify(data),
  });
  if (r.status === 401) {
    if (path === "/api/me" && method === "GET") return null;
    if (path === "/api/login") throw Error("Incorrect username or password");
    if (path === "/api/password") throw Error("Incorrect current password");
    location.reload();
    throw Error("Session expired");
  }
  if (r.status === 403) {
    throw Error("Access denied or invalid invitation");
  }
  if (r.status === 409) {
    if (path === "/api/setup") {
      location.reload();
      throw Error("Owner already set up");
    }
    if (path === "/api/users" || path === "/api/me")
      throw Error("Username unavailable");
    if (path === "/api/agents") throw Error("Agent name already in use");
    throw Error("Revision changed. Reopen the latest version.");
  }
  if (r.status === 400 || r.status === 422)
    throw Error("Check the submitted fields");
  if (r.status === 404) throw Error("Not found");
  if (r.status === 429) throw Error("Too many attempts. Try again later.");
  if (!r.ok) throw Error(`Request failed (${r.status})`);
  if (r.status !== 204) return r.json();
}
export async function tool(name: string, args: object = {}) {
  const reply = await api("/api/tools", {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args },
  });
  if (reply.error) throw Error(reply.error.message);
  const text = reply.result.content[0].text;
  if (reply.result.isError) throw Error(text);
  return JSON.parse(text);
}
export function subscribe(
  signal: AbortSignal,
  receive: (id: string) => void,
  status: (s: string) => void,
) {
  return fetchEventSource("/api/events", {
    signal,
    openWhenHidden: true,
    async onopen(r) {
      if (r.status === 401) {
        location.reload();
        return;
      }
      if (!r.ok) throw Error("Connection failed");
      status("Connected");
    },
    onmessage(e) {
      if (e.data) receive(e.data);
    },
    onclose() {
      throw Error("Disconnected");
    },
    onerror() {
      status("Reconnecting");
      return 3000;
    },
  });
}
