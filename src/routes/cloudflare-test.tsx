// Temporary page for testing the Cloudflare staging backend. Remove before merging to main.
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/cloudflare-test")({ component: CloudflareTest });

const API = "https://sidethoughts-api-staging.ronad717.workers.dev";
const VISITOR = "st_cf_visitor_token";
const STAFF = "st_cf_staff_token";

type Account = { id: string; username: string; is_creator: boolean; is_moderator: boolean };
type Msg = { id: string; username: string; content: string | null; is_creator: boolean; is_moderator: boolean };
type Mod = { id: string; username: string };

async function api(path: string, method = "GET", token?: string | null, body?: unknown) {
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function CloudflareTest() {
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<Account | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [online, setOnline] = useState(0);
  const [status, setStatus] = useState("Connecting…");
  const [text, setText] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [invite, setInvite] = useState("");
  const [mods, setMods] = useState<Mod[]>([]);
  const socket = useRef<WebSocket | null>(null);

  const run = (task: () => Promise<unknown>) => task().catch((e: Error) => setStatus(e.message));

  const signIn = useCallback(async () => {
    const staff = localStorage.getItem(STAFF);
    if (staff) {
      try {
        const data = await api("/v1/me", "GET", staff);
        setMe(data.account);
        setToken(staff);
        return;
      } catch {
        localStorage.removeItem(STAFF);
      }
    }
    const saved = localStorage.getItem(VISITOR);
    const data = await api("/v1/visitor", "POST", saved, {});
    const next: string = data.token ?? saved;
    localStorage.setItem(VISITOR, next);
    setMe(data.account);
    setToken(next);
  }, []);

  useEffect(() => {
    run(signIn);
  }, [signIn]);

  useEffect(() => {
    if (!token) return;
    const ws = new WebSocket(`${API.replace("https", "wss")}/v1/rooms/chat/socket`);
    socket.current = ws;
    ws.onopen = () => ws.send(JSON.stringify({ type: "auth", token }));
    ws.onclose = () => setStatus("Disconnected. Reload to reconnect.");
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === "history") {
        setMessages(data.messages);
        setStatus("Connected");
      }
      if (data.type === "message") setMessages((list) => [...list, data.message].slice(-30));
      if (data.type === "delete") setMessages((list) => list.filter((m) => m.id !== data.id));
      if (data.type === "presence") setOnline(data.count);
      if (data.type === "error") setStatus(data.error);
      if (data.type === "reported") setStatus("Report saved");
    };
    return () => {
      ws.onclose = null;
      ws.close();
    };
  }, [token]);

  const emit = (data: object) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(data));
  };

  const useStaffToken = async (next: string) => {
    localStorage.setItem(STAFF, next);
    await signIn();
  };

  const loadMods = async () => setMods((await api("/v1/staff/moderators", "GET", token)).moderators);
  const button = "rounded-md border border-input px-3 py-1 text-sm";
  const field = "min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-1 text-sm";

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 text-foreground">
      <h1 className="text-xl font-semibold">Cloudflare staging test</h1>
      <p className="text-sm text-muted-foreground">Test data only. Nothing here touches your live chat.</p>
      <p className="text-sm">
        You are <strong>{me?.username ?? "…"}</strong>
        {me?.is_creator ? " (creator)" : me?.is_moderator ? " (moderator)" : ""}. Online: {online}. {status}
      </p>

      <ul className="max-h-80 space-y-1 overflow-y-auto rounded-md border border-input p-2 text-sm">
        {messages.map((m) => (
          <li key={m.id} className="flex justify-between gap-2">
            <span className="break-words">
              <strong>{m.username}{m.is_creator ? " ★" : m.is_moderator ? " ◆" : ""}:</strong> {m.content ?? "[GIF]"}
            </span>
            {me?.is_creator ? (
              <button className={button} onClick={() => emit({ type: "delete", messageId: m.id })}>Delete</button>
            ) : (
              <button className={button} onClick={() => emit({ type: "report", messageId: m.id, reason: "test report" })}>Report</button>
            )}
          </li>
        ))}
      </ul>

      <div className="flex gap-2">
        <input className={field} value={text} onChange={(e) => setText(e.target.value)} placeholder="Test message" />
        <button className={button} onClick={() => { emit({ type: "send", content: text }); setText(""); }}>Send</button>
      </div>

      {!me?.is_creator && !me?.is_moderator && (
        <>
          <div className="flex gap-2">
            <input className={field} type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder="Creator passphrase" />
            <button
              className={button}
              onClick={() => run(async () => {
                const data = await api("/v1/staff/login", "POST", null, { passphrase });
                setPassphrase("");
                await useStaffToken(data.token);
              })}
            >
              Sign in
            </button>
          </div>
          <div className="flex gap-2">
            <input className={field} value={invite} onChange={(e) => setInvite(e.target.value)} placeholder="Moderator invite code" />
            <button
              className={button}
              onClick={() => run(async () => {
                const data = await api("/v1/staff/redeem", "POST", null, { code: invite.trim() });
                setInvite("");
                await useStaffToken(data.token);
              })}
            >
              Join as moderator
            </button>
          </div>
        </>
      )}

      {me?.is_creator && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <button className={button} onClick={() => run(async () => setInvite((await api("/v1/staff/invites", "POST", token)).code))}>New moderator invite</button>
            <button className={button} onClick={() => run(loadMods)}>Show moderators</button>
            <button
              className={button}
              onClick={() => run(async () => {
                await api("/v1/staff/logout-all", "POST", token);
                localStorage.removeItem(STAFF);
                window.location.reload();
              })}
            >
              Sign out everywhere
            </button>
          </div>
          {invite && <p className="break-all text-sm">Invite code: {invite}</p>}
          {mods.map((mod) => (
            <div key={mod.id} className="flex justify-between text-sm">
              <span>{mod.username}</span>
              <button
                className={button}
                onClick={() => run(async () => {
                  await api(`/v1/staff/moderators/${mod.id}`, "DELETE", token);
                  await loadMods();
                })}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
