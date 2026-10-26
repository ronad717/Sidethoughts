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
  let failureReason = "No AI provider key is configured for this deployment.";
    if (CRISIS_TERMS.test(latest)) {
      return {
        answer: "I'm really glad you told me. I'm here with you in this moment, but I can't provide emergency help. If you might act on these thoughts or someone is in immediate danger, please contact your local emergency services now and reach out to a trusted person who can stay with you. You don't have to handle this alone. Are you in immediate danger right now?",
        mode: "safety" as const,
        reason: null,
      };
    }

    const key = process.env.OPENAI_API_KEY;
    if (key) {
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
        if (response.ok) {
          const json = await response.json() as { output_text?: string };
          const answer = String(json.output_text || "").trim();
          if (answer) return { answer, mode: "ai" as const, reason: null };
          failureReason = "OpenAI returned an empty reply.";
        } else {
          failureReason = "OpenAI returned HTTP " + response.status + ".";
        }
      } catch {
        failureReason = "The OpenAI request could not reach its service.";
        // Try the optional Gemini provider below if OpenAI is unavailable.
      }
    }

    // Gemini API can be used with a free-tier Google AI Studio key; keep the key server-side.
    // Configure GEMINI_API_KEY in Vercel to enable generative replies without requiring OpenAI.
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
      try {
        const history = data.messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: SUPPORT_SYSTEM }] },
              contents: history,
              generationConfig: { maxOutputTokens: 350, temperature: 0.7 },
            }),
          },
        );
        if (response.ok) {
          const json = await response.json() as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const answer = (json.candidates?.[0]?.content?.parts ?? [])
            .map((part) => part.text ?? "")
            .join("")
            .trim();
          if (answer) return { answer, mode: "ai" as const, reason: null };
          failureReason = "Gemini responded, but did not provide a text reply.";
        } else {
          failureReason = "Gemini returned HTTP " + response.status + ". Check that the key is valid, the model is available, and the API is enabled for its project.";
        }
      } catch {
        failureReason = "The Gemini request could not reach its service. Check the deployment runtime logs and try again.";
      }
    }

    return {
      answer: "I'm here to listen. That sounds like it may be a lot to carry, and you don't have to make it neat or explain it perfectly. What part of it has been weighing on you the most?",
      mode: "guided" as const,
      reason: failureReason,
    };
  });
