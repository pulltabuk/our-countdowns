// Makes a moving picture from the person's words, or changes one they have already seen. The AI draws it, is shown stills
// of the result, and puts right what it sees. Reached through Netlify's AI Gateway, which supplies the credentials.
import type AnthropicType from "@anthropic-ai/sdk";
import { ENDING_BRIEF, FILM_BRIEF, changeBrief, lookOver } from "./film-brief.mts";
import { FILM } from "./film-engine.js";
import { contactSheet } from "./film-look.mts";

export type Ask = { words: string; title?: string; ending?: boolean; art?: string; change?: string };
export type Made = { ok: true; art: string; tokens: { in: number; cached: number; out: number }; steps: string[] } | { ok: false; why: "off" | "busy" | "slow" | "refused" | "empty" | "failed" };
const MODEL = "claude-opus-5-5";

/** The film as the AI is shown it: one element or group to a line near the top, so that it is easy to quote. */
export const laidOut = (art: string) => {
  const lay = (nodes: any[], deep: number): string => nodes.map(([k, a, c]) => (k === "g" && deep < 3 ? FILM.write([[k, a, []]]).replace("</g>", "") + "\n" + lay(c, deep + 1) + "</g>\n" : FILM.write([[k, a, c]]) + "\n")).join("");
  return lay(FILM.read(art), 0).trim();
};

/** Applies the AI's edits. Each names text that must occur exactly once; line breaks and spacing may differ. */
export function applyEdits(script: string, reply: string): { script: string; done: number; missed: number } {
  let done = 0, missed = 0;
  for (const [, find, put] of reply.matchAll(/<<<[^\S\n]*\n([\s\S]*?)\n?===[^\S\n]*\n?([\s\S]*?)\n?>>>/g)) {
    const want = find.trim(), exact = script.split(want).length - 1;
    if (want && exact === 1) { script = script.replace(want, () => put.trim()); done++; continue; }
    const loose = want && exact === 0 ? new RegExp(want.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+").replace(/></g, ">\\s*<"), "g") : null;
    if (loose && (script.match(loose) || []).length === 1) { script = script.replace(loose, () => put.trim()); done++; } else missed++;
  }
  return { script, done, missed };
}

const shapesIn = (art: string) => (art.match(/<[a-z]+ /g) || []).filter((t) => t !== "<g ").length;
const bare = (reply: string) => reply.replace(/```[a-z]*\n?/g, "").trim();

export async function makeFilm(ask: Ask, stage: (s: string) => Promise<void> | void = () => {}, opt: { effort?: string; model?: string; looks?: number } = {}): Promise<Made> {
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, why: "off" }; // the gateway is not active for this site
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic(), until = Date.now() + 8 * 60_000, tokens = { in: 0, cached: 0, out: 0 }, steps: string[] = [];
  const talk: AnthropicType.MessageParam[] = [];
  const say = async (effort: string) => {
    const t0 = Date.now();
    const msg = await client.messages.stream(
      { model: opt.model || MODEL, max_tokens: 32000, output_config: { effort: effort as "low" }, cache_control: { type: "ephemeral" }, system: FILM_BRIEF, messages: talk },
      { timeout: Math.max(20_000, until - Date.now()), maxRetries: 1 },
    ).finalMessage();
    tokens.in += msg.usage.input_tokens + (msg.usage.cache_creation_input_tokens || 0);
    tokens.cached += msg.usage.cache_read_input_tokens || 0;
    tokens.out += msg.usage.output_tokens;
    talk.push({ role: "assistant", content: msg.content });
    let text = "";
    for (const block of msg.content) if (block.type === "text") text += block.text;
    steps.push(Math.round((Date.now() - t0) / 1000) + "s " + msg.usage.output_tokens + " " + msg.stop_reason);
    return { text: bare(text), stop: msg.stop_reason };
  };
  const picture = async (art: string) => {
    try { const s = await contactSheet(art); return { times: s.times, block: [{ type: "image" as const, source: { type: "base64" as const, media_type: "image/png" as const, data: s.png } }] }; }
    catch (e) { console.error("stills failed", e); return null; }
  };
  try {
    const change = ask.change || "", effort = opt.effort || "medium";
    let script: string;
    await stage("drawing");
    if (change && ask.art) {
      const before = laidOut(ask.art), seen = await picture(ask.art);
      talk.push({ role: "user", content: [...(seen?.block || []), { type: "text", text: changeBrief(ask.words, before, change, !!ask.ending, seen?.times || []) }] });
      const r = await say(effort);
      if (r.stop === "refusal") return { ok: false, why: "refused" };
      const e = applyEdits(before, r.text);
      script = e.done ? e.script : r.text;
      if (!e.done && shapesIn(FILM.clean(script)) < 10) return { ok: false, why: "empty" };
    } else {
      talk.push({ role: "user", content: (ask.ending ? ENDING_BRIEF : "Make a film of: ") + ask.words + (ask.title ? "\n(It is for an event called: " + ask.title + ")" : "") });
      const r = await say(effort);
      if (r.stop === "refusal") return { ok: false, why: "refused" };
      script = r.text;
    }
    let art = FILM.clean(script);
    if (shapesIn(art) < 5) return { ok: false, why: "empty" };
    // the film is good enough to keep from here on: if looking it over fails, what there is is used
    for (let i = 0; i < (opt.looks ?? 1); i++) {
      if (Date.now() > until - 60_000) break;
      try {
        await stage("checking");
        const notes: string[] = [];
        FILM.read(script, notes);
        const seen = await picture(script);
        if (!seen) break;
        talk.push({ role: "user", content: [...seen.block, { type: "text", text: lookOver(seen.times, notes, change) }] });
        const r = await say(effort), e = applyEdits(script, r.text), better = FILM.clean(e.script);
        steps.push(e.done ? e.done + " put right" + (e.missed ? ", " + e.missed + " missed" : "") : r.text.slice(0, 40));
        if (r.stop !== "end_turn" || !e.done || shapesIn(better) < 0.6 * shapesIn(art)) break;
        script = e.script; art = better;
      } catch (e) { console.error("looking over failed", e); break; }
    }
    return { ok: true, art, tokens, steps };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { ok: false, why: "busy" };
    if (e instanceof Anthropic.APIConnectionTimeoutError) return { ok: false, why: "slow" };
    if (e instanceof Anthropic.APIError) {
      console.error("film failed", e.status, e.message);
      return { ok: false, why: e.status === 529 || e.status === 503 ? "busy" : "failed" };
    }
    console.error("film failed", e);
    return { ok: false, why: "failed" };
  }
}
