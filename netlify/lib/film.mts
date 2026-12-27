// What happens on the day itself, chosen per event by the administrator only: a moving picture on the event's page.
import { sanitizeFilm } from "./art.mts";

// k: "none" (no moving picture), "drive" (the built-in drive home, with its own ending if there is art) or "own" (made from
// the person's words).
// Nothing stored means the app suggests one from the event's name.
export type Film = { k: "none" | "drive" | "own"; place?: string; text?: string; art?: string };

export function cleanFilm(v: unknown): Film | null {
  const f = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  if (f.k === "none") return { k: "none" };
  if (f.k === "drive") {
    const place = String(f.place ?? "").replace(/[^\p{L}\p{M}\s'’.-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 24);
    const end = f.art ? sanitizeFilm(f.art) : "";
    return { k: "drive", ...(place ? { place } : {}), ...(end ? { text: String(f.text ?? "").slice(0, 200).trim(), art: end } : {}) };
  }
  if (f.k === "own") {
    const art = sanitizeFilm(f.art);
    if (art) return { k: "own", text: String(f.text ?? "").slice(0, 200).trim(), art };
  }
  return null;
}

/** The two "on the day" choices to store with an event. Only the administrator's phone may change them; a save from any
    other phone (or an older copy of the app, which does not send them) keeps what was there. */
export function dayChoices(isAdmin: boolean, sent: Record<string, unknown>, prev: Record<string, unknown> | null) {
  const out: { film?: Film; noconf?: true } = {};
  const from = isAdmin && ("film" in sent || "noconf" in sent) ? sent : prev || {};
  const film = cleanFilm(from.film);
  if (film) out.film = film;
  if (from.noconf) out.noconf = true;
  return out;
}
