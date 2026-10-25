import { createFileRoute } from "@tanstack/react-router";

type Scene = { title: string; visual: string; camera: string; audio: string; caption: string; text: string };
type AdPlan = { hook: string; scenes: Scene[]; caption: string; hashtags: string[] };

function fallback(platform: string, format: string, goal: string, trend: string): { ok: true; ai: false; plan: AdPlan } {
  const hook =
    format === "Comment reply"
      ? "someone asked what I use when I don't want to explain everything"
      : format === "POV"
        ? "POV: you need to say something, but you don't want a whole group chat about it"
        : "I found a site that's actually pretty good for just talking things out.";

  return {
    ok: true,
    ai: false,
    plan: {
      hook,
      scenes: [
        {
          title: "0–6s",
          visual: "Handheld selfie, start mid-thought. No intro, logo animation, or polished title card.",
          camera: "Front camera, slightly too close/off-center like a real selfie video, not framed perfectly.",
          audio: "Room tone only — no music yet. Voice sounds normal, not mic'd.",
          caption: "no one talks about this at 3am",
          text: hook,
        },
        {
          title: "6–12s",
          visual: "Normal bedroom/desk shot with a tiny pause before the next line.",
          camera: "Same handheld angle, minor natural shake, no cuts.",
          audio: "Still no music — a quiet room-noise beat, then the voice continues.",
          caption: "i just needed to say it somewhere",
          text: "I just wanted somewhere to put the thought without turning it into a whole conversation.",
        },
        {
          title: "12–18s",
          visual: "Real screen recording of the actual Sidethoughts site, scrolled at normal human speed — no zoom effects.",
          camera: "Screen-record only, phone held naturally, slight cursor/finger visible tapping.",
          audio: "Light, quiet background music fades in under the voice, not over it.",
          caption: "picked a room and just typed",
          text: "I opened Sidethoughts, picked a room, and wrote it out.",
        },
        {
          title: "18–24s",
          visual: "Back to the creator. Natural reaction and imperfect timing; no exaggerated acting.",
          camera: "Cut back to selfie framing, same lighting as scene 1 for continuity.",
          audio: "Music continues quietly under the voice.",
          caption: "that was genuinely it",
          text: "Honestly, that was enough. I didn't need a big speech.",
        },
        {
          title: "24–30s",
          visual: "Hold on the real website briefly. Small corner caption instead of a giant CTA.",
          camera: "Screen recording again, static hold, no dramatic zoom or flashy transition.",
          audio: "Music dips slightly, no sound effect stinger on the CTA.",
          caption: "sidethoughts.co — if you need it",
          text: "If you need somewhere to say it, you can try Sidethoughts.",
        },
      ],
      caption: `${goal}. Film it like a normal recommendation, not a commercial.${trend ? ` Use the supplied trend only for its pacing: ${trend}` : ""}`,
      hashtags: platform === "TikTok" ? ["#sidethoughts", "#pov", "#relatable"] : ["#sidethoughts", "#reels", "#relatable"],
    },
  };
}

const adPlanSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    hook: { type: "string" },
    scenes: {
      type: "array",
      minItems: 5,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          title: { type: "string" },
          visual: { type: "string" },
          camera: { type: "string" },
          audio: { type: "string" },
          caption: { type: "string" },
          text: { type: "string" },
        },
        required: ["title", "visual", "camera", "audio", "caption", "text"],
      },
    },
    caption: { type: "string" },
    hashtags: { type: "array", items: { type: "string" }, maxItems: 6 },
  },
  required: ["hook", "scenes", "caption", "hashtags"],
};

export const Route = createFileRoute("/api/creator/ad-agent")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json() as {
            callerCode?: string;
            platform?: string;
            format?: string;
            goal?: string;
            trend?: string;
          };

          const callerCode = String(body.callerCode || "").trim();
          if (!callerCode) {
            return Response.json({ ok: false, error: "Creator verification required." }, { status: 400 });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: accounts } = await supabaseAdmin
            .from("accounts")
            .select("is_creator")
            .eq("account_number", callerCode)
            .limit(1);

          if (!accounts?.[0]?.is_creator) {
            return Response.json({ ok: false, error: "Only the creator can use the advertising agent." }, { status: 403 });
          }

          const platform = String(body.platform || "TikTok");
          const format = String(body.format || "POV");
          const goal = String(body.goal || "Get people to try Sidethoughts").slice(0, 500);
          const trend = String(body.trend || "").slice(0, 1000);
          const fallbackPlan = fallback(platform, format, goal, trend);

          const key = process.env.OPENAI_API_KEY;
          if (!key) return Response.json(fallbackPlan);

          const prompt = `Create one believable 30-second ${platform} creator short for Sidethoughts, a moderated site for anonymous venting/chatting.
The ad must feel like a real person casually recommending something they use, not an agency commercial and not synthetic/AI-looking.
Use imperfect short spoken lines, natural pauses, ordinary lighting, handheld framing, one normal location, a real screen recording of the website, subtle captions, and a soft CTA.
Do not invent statistics, testimonials, medical/therapy claims, dramatic stock-ad language, fake UI, fake comments, or impossible visuals.
Do not make the creator sound scripted or overly polished.
Format: ${format}. Goal: ${goal}. Trend reference: ${trend || "none"}.
Build a clear five-beat micro-story across 0–30 seconds: (1) an intriguing hook, (2) establish the question/problem, (3) deepen it with a surprising detail, (4) reveal/payoff, and (5) a memorable ending with a gentle Sidethoughts mention only if it fits the goal. The story should be interesting even to someone who never clicks or buys anything. Use a varied visual progression and motivated camera movement; avoid repeating the same scene with different captions. Return exactly five scenes covering 0–30 seconds, roughly six seconds each. For every single scene, fill in all six fields with real,
specific detail — never leave one vague or generic:
- title: the time range, e.g. "0–6s".
- visual: what's physically happening/shown in the shot.
- camera: framing, angle, movement, and any cut — treat this like a real shot list, not a summary.
- audio: what's actually audible in that moment (room tone, quiet music fading in/out, no sound effects/stingers).
- caption: the short on-screen text overlay for that moment (can differ from the spoken line).
- text: the spoken line or voiceover for that moment.`;

          try {
            const response = await fetch("https://api.openai.com/v1/responses", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${key}`,
                "content-type": "application/json",
              },
              body: JSON.stringify({
                model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
                input: prompt,
                text: {
                  format: {
                    type: "json_schema",
                    name: "ad_plan",
                    strict: true,
                    schema: adPlanSchema,
                  },
                },
                max_output_tokens: 1100,
              }),
            });

            if (!response.ok) return Response.json(fallbackPlan);

            const data = await response.json() as { output_text?: string };
            let plan: AdPlan;
            try {
              plan = JSON.parse(String(data.output_text || "").trim()) as AdPlan;
            } catch {
              return Response.json(fallbackPlan);
            }

            if (!plan.hook || !Array.isArray(plan.scenes) || plan.scenes.length !== 5) {
              return Response.json(fallbackPlan);
            }

            return Response.json({
              ok: true,
              ai: true,
              plan: {
                hook: String(plan.hook).slice(0, 500),
                scenes: plan.scenes.slice(0, 5).map((scene) => ({
                  title: String(scene.title).slice(0, 80),
                  visual: String(scene.visual).slice(0, 500),
                  camera: String(scene.camera ?? "").slice(0, 300),
                  audio: String(scene.audio ?? "").slice(0, 300),
                  caption: String(scene.caption ?? "").slice(0, 120),
                  text: String(scene.text).slice(0, 300),
                })),
                caption: String(plan.caption || "").slice(0, 700),
                hashtags: Array.isArray(plan.hashtags)
                  ? plan.hashtags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 6)
                  : [],
              },
            });
          } catch {
            // The editor still returns a usable creator-style plan if the external AI service is down.
            return Response.json(fallbackPlan);
          }
        } catch (error) {
          return Response.json({ ok: false, error: error instanceof Error ? error.message : "Ad agent failed." }, { status: 400 });
        }
      },
    },
  },
});
