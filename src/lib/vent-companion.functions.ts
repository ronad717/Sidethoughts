import { createServerFn } from "@tanstack/react-start";

type VentMessage = { role: "user" | "assistant"; content: string };

const SUPPORT_SYSTEM = `You are the Vent Companion inside Sidethoughts. You are a warm, grounded, nonjudgmental listener — not a therapist, doctor, or crisis service.
Listen first. Reflect the feeling you hear without assuming you know everything. Ask one gentle open question at a time. Do not rush to fix, lecture, minimize, diagnose, or force positivity. If the person asks for advice, offer a few small, optional ideas. Respect that they may only want to vent.
Keep replies natural and concise (usually 2–5 sentences). Never claim to be human, a professional, or a replacement for real support. Encourage reaching out to a trusted person when appropriate.
Do not encourage self-harm, suicide, violence, abuse, or dangerous acts. If they may be in immediate danger or say they intend to harm themselves or someone else, respond compassionately, encourage contacting local emergency services now and reaching a trusted person who can stay with them. Do not make promises of confidentiality. Do not ask for identifying details, addresses, passwords, or account codes. This is a support chat, not emergency care.`;

const CRISIS_TERMS = /\b(suicid(?:e|al)|kill myself|end my life|hurt myself|self[- ]?harm|overdose|want to die|kill someone|hurt someone)\b/i;

export const askVentCompanion = createServerFn({ method: "POST" })
  .validator((input: { messages: VentMessage[] }) => {
    const messages = Array.isArray(input?.messages)
      ? input.messages.slice(-12).map((m) => ({
          role: m?.role === "assistant" ? "assistant" as const : "user" as const,
          content: String(m?.content ?? "").trim().slice(0, 1800),
        })).filter((m) => m.content)
      : [];
    if (!messages.length || messages[messages.length - 1].role !== "user") {
      throw new Error("Write a message first.");
    }
    return { messages };
  })
  .handler(async ({ data }) => {
    const latest = data.messages[data.messages.length - 1].content;
    if (CRISIS_TERMS.test(latest)) {
      return {
        answer: "I'm really glad you told me. I'm here with you in this moment, but I can't provide emergency help. If you might act on these thoughts or someone is in immediate danger, please contact your local emergency services now and reach out to a trusted person who can stay with you. You don't have to handle this alone. Are you in immediate danger right now?",
        mode: "safety" as const,
      };
    }

    const key = process.env.OPENAI_API_KEY;
    if (!key) {
      return {
        answer: "I'm here to listen. That sounds like it may be a lot to carry, and you don't have to make it neat or explain it perfectly. What part of it has been weighing on you the most?",
        mode: "guided" as const,
      };
    }

    try {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
          instructions: SUPPORT_SYSTEM,
          input: data.messages.map((m) => ({ role: m.role, content: m.content })),
          max_output_tokens: 350,
        }),
      });
      if (!response.ok) {
        return {
          answer: "I'm still here with you, even though I couldn't generate a full reply just now. You can keep writing, or try again in a moment. What feels most important for me to understand?",
          mode: "guided" as const,
        };
      }
      const json = await response.json() as { output_text?: string };
      const answer = String(json.output_text || "").trim();
      return {
        answer: answer || "I'm listening. What would you like me to understand about this?",
        mode: "ai" as const,
      };
    } catch {
      return {
        answer: "I'm here to listen, though the reply service is having trouble right now. You can keep getting it off your chest. What happened next?",
        mode: "guided" as const,
      };
    }
  });
