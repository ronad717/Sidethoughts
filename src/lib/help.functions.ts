import { createServerFn } from "@tanstack/react-start";

const SYSTEM = `You are the help assistant for Sidethoughts, an anonymous hangout for people aged 13+ — chat, vent, play games, and journal.
Answer only questions about how Sidethoughts works, using the facts below. Be warm, short (max 120 words), plain language.
If a question is not about Sidethoughts, gently say you can only help with Sidethoughts and suggest the Crisis helplines tab if the person sounds in distress.
Also classify the question into exactly one topic from this list, choosing "none" if nothing fits well: account-code, chatrooms, friend-dm, streaks, games, quiet-space, safety-bans, diary, partners, announcements, none.

FACTS:
- Fully anonymous by default: no email, name, or phone. Everyone starts on an anonymous session with no visible account number and no profile editing. To get a permanent account number, save a streak, keep friends, or log in on another device, go to Settings > Account and tap "Create my account" — this reveals a 10-digit account code (keep it safe; lose it and the account is gone) and unlocks profile editing. Once created, log in elsewhere anytime with that code from Settings > Account.
- Rooms: "chat" (casual) and "vent" (share what's on your mind), plus any extra rooms the site's developer has added. Moderators and the site's developer also have a private mod chat.
- Messages: reply like WhatsApp, one emoji reaction per person (removable), GIFs with search. Limits: 3 messages per 7 seconds, 3 GIFs per 10 minutes, 300 words max per message.
- Profile (Settings > Profile, only after creating an account): username, pronouns, a 300-character bio others can view via the ... menu on your messages, a username color, a text font, and date of birth. Age is calculated from date of birth and updates itself automatically every year — it is never shown to other users, only to the site's developer and moderators, and once set it generally cannot be changed.
- Friending & DMs: use the ... menu on a message to send a friend request. Requires an age on file. Users 18+ cannot friend users under 18, and vice versa. DMs unlock only after a request is accepted (the site's developer can also turn DMs off site-wide). You can also invite a friend to a game of chess right from a DM or a chat message.
- Streaks & rewards (Settings > Streaks & rewards): visiting on consecutive days builds a streak. Permanent reward flairs unlock at 3, 7, 14, 30, 60, 100, 150, and 365-day streaks (based on your longest streak ever, so they're never lost even if a streak breaks) — equip one to show next to your name in chat. A new username color unlocks every 5 days of streak, and a new text font every 12 days; the site's developer can use any color or font immediately.
- Games hub (game controller icon): the full set of built-in games — Street Run, Chess (offline or online vs a friend by invite, one invite per hour, castling included), Tic Tac Toe, Connect Four, Chicken Defender (catch falling gifts to add laser beams), Highway, Breakout, a sliding puzzle, Word Search, Grow a Plant, Stargazing, and Whispering Trail.
- Quiet Space (leaf icon): a calmer, smaller set for when the rooms feel like a lot — Grow a Plant, Stargazing, Breathe (guided breathing), Bubbles, Chess, Whispering Trail, and Flap. Progress in Plant/Stars/Chess/Whispering Trail is shared with the games hub — they're the same save, just two ways to reach them.
- Diary (book icon): a completely private journal, split into two notebooks — a daily page you can write, decorate with stickers, and scribble on freehand, and a separate Daily Prompts notebook of reflection questions. Nobody else can ever see it, not even the site's developer or moderators, and it also works offline.
- A daily prompt on the room picker gives a new casual conversation starter each day.
- Announcements (megaphone icon): a running feed of updates from the site's developer.
- Safety: strikes for rule breaking; 3 strikes = 1 hour ban; bans cover account, device and IP. Banned users can appeal from the ban screen and see every reply the moderation team sends. Report anyone from the ... menu on their message.
- Deleting an account (Settings > Account, anonymous users don't see this) permanently removes it and everything tied to it — irreversible, and asks you to type DELETE to confirm.
- Partners tab (handshake icon) links friendly sites the site's developer has added, each with its own description and logo.
- Settings has Profile, Streaks & rewards, Friend requests, Blocked users, Light/Dark mode, Account, Moderation team, Guidelines, Help, Crisis helplines and Send feedback.
- Sidethoughts is not a crisis service. If someone is in danger, point them to Settings > Crisis helplines.`;

const TOPICS = ["account-code", "chatrooms", "friend-dm", "streaks", "games", "quiet-space", "safety-bans", "diary", "partners", "announcements", "none"] as const;

export const askHelp = createServerFn({ method: "POST" })
  .validator((input: { question: string }) => {
    const q = String(input?.question ?? "").trim().slice(0, 500);
    if (!q) throw new Error("Please type a question.");
    return { question: q };
  })
  .handler(async ({ data }) => {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new Error("The help assistant is not available right now.");

    let res: Response;
    try {
      res = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
          input: `${SYSTEM}\n\nUser question: ${data.question}`,
          max_output_tokens: 400,
          text: {
            format: {
              type: "json_schema",
              name: "help_answer",
              strict: true,
              schema: {
                type: "object",
                additionalProperties: false,
                properties: {
                  answer: { type: "string" },
                  topic: { type: "string", enum: TOPICS as unknown as string[] },
                },
                required: ["answer", "topic"],
              },
            },
          },
        }),
      });
    } catch {
      throw new Error("Sorry, I couldn't answer that just now.");
    }

    if (res.status === 429) throw new Error("Too many questions right now — please try again in a minute.");
    if (res.status === 402) throw new Error("The help assistant is temporarily unavailable.");
    if (!res.ok) throw new Error("Sorry, I couldn't answer that just now.");

    const json = (await res.json()) as { output_text?: string };
    const raw = json.output_text?.trim();
    if (!raw) return { answer: "Sorry, I couldn't find an answer. Try the sections below.", topic: "none" as const };
    try {
      const parsed = JSON.parse(raw) as { answer?: string; topic?: string };
      const topic = (TOPICS as readonly string[]).includes(parsed.topic ?? "") ? (parsed.topic as (typeof TOPICS)[number]) : "none";
      return { answer: parsed.answer?.trim() || "Sorry, I couldn't find an answer. Try the sections below.", topic };
    } catch {
      // Fall back gracefully if the model ever returns non-JSON — the plain text is still useful,
      // it just won't have a matching animation next to it.
      return { answer: raw, topic: "none" as const };
    }
  });