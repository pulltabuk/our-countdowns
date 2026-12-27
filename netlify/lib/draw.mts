// Asks the AI model to draw a poster picture from a few words, then passes the result through the safety filter.
// The model is reached through Netlify's AI Gateway, which supplies the credentials; nothing is stored there.
import { ART_BRIEF, ENDING_BRIEF, FILM_BRIEF, countShapes, sanitizeArt, sanitizeFilm } from "./art.mts";

export type Drawn = { ok: true; art: string; usage?: { input: number; output: number } } | { ok: false; why: "off" | "busy" | "slow" | "refused" | "empty" | "failed" };

export async function drawArt(words: string, eventName = "", film = false, ending = false): Promise<Drawn> {
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, why: "off" }; // the gateway is not active for this site
  const { default: Anthropic } = await import("@anthropic-ai/sdk"); // loaded only when a picture is being drawn
  const client = new Anthropic();
  try {
    const stream = client.messages.stream(
      {
        model: "claude-opus-5-5",
        max_tokens: film ? 12000 : 8000,
        output_config: { effort: "low" }, // a small drawing: keeps it quick, well inside the function's time limit
        system: film ? FILM_BRIEF : ART_BRIEF,
        messages: [{ role: "user", content: (film ? (ending ? ENDING_BRIEF : "Make a moving picture of: ") : "Draw: ") + words + (eventName ? "\n(It is for an event called: " + eventName + ")" : "") }],
      },
      { timeout: 50_000, maxRetries: 0 },
    );
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") return { ok: false, why: "refused" };
    let text = "";
    for (const block of msg.content) if (block.type === "text") text += block.text;
    const art = film ? sanitizeFilm(text) : sanitizeArt(text);
    if (countShapes(art) < 3) return { ok: false, why: "empty" };
    return { ok: true, art, usage: { input: msg.usage.input_tokens, output: msg.usage.output_tokens } };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { ok: false, why: "busy" };
    if (e instanceof Anthropic.APIConnectionTimeoutError) return { ok: false, why: "slow" };
    if (e instanceof Anthropic.APIConnectionError) return { ok: false, why: "failed" };
    if (e instanceof Anthropic.APIError) {
      console.error("draw failed", e.status, e.message);
      return { ok: false, why: e.status === 529 || e.status === 503 ? "busy" : "failed" };
    }
    console.error("draw failed", e);
    return { ok: false, why: "failed" };
  }
}
