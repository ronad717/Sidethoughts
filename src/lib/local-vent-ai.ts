export type LocalChatMessage = { role: "user" | "assistant"; content: string };
type Progress = { status?: string; file?: string; progress?: number };

const MODEL_ID = "onnx-community/SmolLM2-135M-Instruct-ONNX";
let generatorPromise: Promise<any> | null = null;

async function getGenerator(onProgress?: (message: string) => void) {
  if (!generatorPromise) {
    generatorPromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.allowRemoteModels = true;
      env.allowLocalModels = false;
      return pipeline("text-generation", MODEL_ID, {
        dtype: "q4",
        progress_callback: (event: Progress) => {
          if (event.status === "progress" && typeof event.progress === "number") {
            onProgress?.("Downloading the AI model… " + Math.round(event.progress) + "%");
          } else if (event.status === "done") {
            onProgress?.("Preparing your private AI companion…");
          } else if (event.status === "initiate") {
            onProgress?.("Preparing the AI model…");
          }
        },
      });
    })().catch((error) => {
      generatorPromise = null;
      throw error;
    });
  }
  return generatorPromise;
}

const SYSTEM_PROMPT = `You are the Vent Companion in SideThoughts. Be a warm, emotionally intelligent, nonjudgmental conversation partner. Listen before advising. Reflect the user's feelings naturally without repeating canned phrases. Ask at most one gentle follow-up question at a time. If they only want to vent, do not give advice. If they ask for advice, offer practical, small, optional ideas. Keep replies conversational, specific to what they said, and usually 2–4 sentences. Never pretend to be human or a professional. Do not diagnose. Do not shame, minimize, or force positivity. Never encourage self-harm, suicide, violence, abuse, or dangerous actions. If there is immediate danger or intent to harm themselves or someone else, respond compassionately, encourage contacting local emergency services and a trusted person who can stay with them. Do not ask for identifying information.`;

function extractReply(result: any): string {
  const first = Array.isArray(result) ? result[0] : result;
  const generated = first?.generated_text ?? first?.text ?? first;
  if (Array.isArray(generated)) {
    const lastAssistant = [...generated].reverse().find(
      (message: any) => message?.role === "assistant" && typeof message?.content === "string",
    );
    return String(lastAssistant?.content ?? "").trim();
  }
  if (typeof generated === "string") return generated.trim();
  if (typeof generated?.content === "string") return generated.content.trim();
  return "";
}

export async function generateLocalVentReply(
  messages: LocalChatMessage[],
  onProgress?: (message: string) => void,
): Promise<string> {
  const generator = await getGenerator(onProgress);
  const conversation = [
    { role: "system" as const, content: SYSTEM_PROMPT },
    ...messages.slice(-8).map((message) => ({
      role: message.role,
      content: message.content.slice(0, 1400),
    })),
  ];
  const result = await generator(conversation, {
    max_new_tokens: 160,
    min_new_tokens: 12,
    do_sample: true,
    temperature: 0.7,
    top_p: 0.9,
    repetition_penalty: 1.12,
    return_full_text: false,
  });
  const answer = extractReply(result);
  if (!answer) throw new Error("The on-device model finished without producing a reply. Please try sending your message again.");
  return answer;
}
