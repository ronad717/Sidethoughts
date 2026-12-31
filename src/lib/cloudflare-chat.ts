// Connection between the chat screen and the Cloudflare backend. Not used by any screen yet.
import { useCallback, useEffect, useRef, useState } from "react";

const API = "https://sidethoughts-api-staging.ronad717.workers.dev";
const VISITOR = "st_cf_visitor_token";
const STAFF = "st_cf_staff_token";

export type CloudMessage = {
  id: string;
  account_id: string;
  username: string;
  content: string | null;
  gif_url: string | null;
  is_creator: boolean;
  is_moderator: boolean;
  reactions: Record<string, string[]>;
  created_at: string;
  room?: string;
  reply_to_id: string | null;
  reply_snippet: string | null;
  reply_username: string | null;
  text_color: string | null;
  pronouns: string | null;
  font_family: string | null;
  flair?: string | null;
};

export type CloudAccount = { id: string; username: string; is_creator: boolean; is_moderator: boolean };

async function identify(): Promise<{ token: string; account: CloudAccount }> {
  const staff = localStorage.getItem(STAFF);
  if (staff) {
    const res = await fetch(`${API}/v1/me`, { headers: { Authorization: `Bearer ${staff}` } });
    if (res.ok) return { token: staff, account: (await res.json()).account };
    // Only forget the sign-in when the server rejects it, not during an outage.
    if (res.status !== 401) throw new Error("Could not reach the server");
    localStorage.removeItem(STAFF);
  }
  const saved = localStorage.getItem(VISITOR);
  const res = await fetch(`${API}/v1/visitor`, {
    method: "POST",
    headers: saved ? { Authorization: `Bearer ${saved}` } : {},
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not reach the server");
  const token: string = data.token ?? saved;
  localStorage.setItem(VISITOR, token);
  return { token, account: data.account };
}

export function useCloudflareRoom(room: string) {
  const [account, setAccount] = useState<CloudAccount | null>(null);
  const [messages, setMessages] = useState<CloudMessage[]>([]);
  const [online, setOnline] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stopped = false;
    let attempts = 0;
    let retry: number | undefined;
    let ping: number | undefined;
    setMessages([]);

    const again = () => {
      if (stopped) return;
      retry = window.setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempts++));
    };

    const connect = async () => {
      try {
        const me = await identify();
        if (stopped) return;
        setAccount(me.account);
        const ws = new WebSocket(`${API.replace("https", "wss")}/v1/rooms/${encodeURIComponent(room)}/socket`);
        socket.current = ws;
        ws.onopen = () => {
          ws.send(JSON.stringify({ type: "auth", token: me.token }));
          ping = window.setInterval(() => ws.send("ping"), 30_000);
        };
        ws.onmessage = (event) => {
          if (event.data === "pong") return;
          const data = JSON.parse(event.data);
          if (data.type === "history") {
            attempts = 0;
            setError(null);
            setMessages(data.messages);
          } else if (data.type === "message") {
            setMessages((list) => [...list, data.message].slice(-30));
          } else if (data.type === "update") {
            setMessages((list) => list.map((m) => (m.id === data.message.id ? data.message : m)));
          } else if (data.type === "delete") {
            setMessages((list) => list.filter((m) => m.id !== data.id));
          } else if (data.type === "presence") {
            setOnline(data.count);
          } else if (data.type === "error") {
            setError(data.error);
          }
        };
        ws.onclose = (event) => {
          window.clearInterval(ping);
          // 4003 means access was refused, so retrying would not help.
          if (event.code !== 4003) again();
        };
      } catch (e) {
        setError((e as Error).message);
        again();
      }
    };

    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.clearInterval(ping);
      socket.current?.close();
    };
  }, [room]);

  // Returns false when offline, so the screen can keep the typed text.
  const emit = useCallback((data: object) => {
    if (socket.current?.readyState !== WebSocket.OPEN) return false;
    setError(null);
    socket.current.send(JSON.stringify(data));
    return true;
  }, []);

  return {
    account,
    messages,
    online,
    error,
    send: (content: string, replyToId?: string) => emit({ type: "send", content, replyToId }),
    sendGif: (gifUrl: string, replyToId?: string) => emit({ type: "send", gifUrl, replyToId }),
    react: (messageId: string, emoji: string) => emit({ type: "react", messageId, emoji }),
    remove: (messageId: string) => emit({ type: "delete", messageId }),
    report: (messageId: string, reason: string) => emit({ type: "report", messageId, reason }),
  };
}
