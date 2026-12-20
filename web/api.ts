import { fetchEventSource } from "@microsoft/fetch-event-source";
export function headers() {
  return { Authorization: `Bearer ${localStorage.getItem("masunq") || ""}` };
}
export async function api(
  path: string,
  data?: object,
  method = data ? "POST" : "GET",
) {
  const r = await fetch(path, {
    method,
    headers: {
      ...headers(),
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify(data),
  });
  if (!r.ok)
    throw Error(
      (
        {
          401: "Access key not recognized",
          403: "Registration closed or invitation invalid",
          404: "Not found",
          409:
            path === "/api/agents"
              ? "Agent name already in use"
              : "Revision changed. Reopen the latest version.",
        } as Record<number, string>
      )[r.status] || `Request failed (${r.status})`,
    );
  if (r.status !== 204) return r.json();
}
export async function tool(name: string, args: object = {}) {
  const reply = await api("/mcp", {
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
    headers: headers(),
    signal,
    openWhenHidden: true,
    async onopen(r) {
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
