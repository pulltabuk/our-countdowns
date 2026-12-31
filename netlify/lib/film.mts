// What happens on the day itself, chosen per event by either person: a moving picture on the event's page.
import { FILM } from "./film-engine.js";

// k: "none" (no moving picture), "drive" (the built-in drive home, with its own ending if there is art) or "own" (made from
// the person's words).
// Nothing stored means the app suggests one from the event's name.
export type Film = { k: "none" | "drive" | "own"; place?: string; text?: string; art?: string; by?: string };

export function cleanFilm(v: unknown): Film | null {
  const f = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  if (f.k === "none") return { k: "none" };
  if (f.k === "drive") {
    const place = String(f.place ?? "").replace(/[^\p{L}\p{M}\s'’.-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 24);
    const end = FILM.clean(String(f.art ?? ""));
    return { k: "drive", ...(place ? { place } : {}), ...(end ? { text: String(f.text ?? "").slice(0, 400).trim(), art: end } : {}) };
  }
  if (f.k === "own") {
    const art = FILM.clean(String(f.art ?? ""));
    if (art) return { k: "own", text: String(f.text ?? "").slice(0, 400).trim(), art };
  }
  return null;
}

/** The two "on the day" choices to store with an event. Either person may set them, but only on purpose: the app says so
    with "onday". Any other save, such as ticking the list on a phone that has not caught up, keeps what is stored, so it
    can never put back an old moving picture. Copies of the app from before 31 December 2026 do not send "onday"; there
    only the administrator's phone could choose (oldAdmin). "by" is who made the one that is there. */
export function dayChoices(sent: Record<string, unknown>, prev: Record<string, unknown> | null, oldAdmin: boolean, who: string) {
  const out: { film?: Film; noconf?: true } = {};
  const set = "onday" in sent ? !!sent.onday || !prev : oldAdmin && ("film" in sent || "noconf" in sent);
  const from = set ? sent : prev || {};
  const film = cleanFilm(from.film);
  if (film) {
    const was = cleanFilm(prev?.film), kept = !!was && was.k === film.k && (was.art || "") === (film.art || "");
    const by = kept || !set ? String((prev?.film as Film | undefined)?.by || "") : who;
    out.film = film.k !== "none" && by ? { ...film, by } : film;
  }
  if (from.noconf) out.noconf = true;
  return out;
}

/** For the Activity list: a line when someone's save removed the moving picture the other person had put there. Says
    nothing about what is in it, and nothing when a first one is made or someone replaces their own, so it stays a surprise.
    Ones made before names were kept can only have come from the administrator's phone. */
export function filmNews(prev: Record<string, unknown> | null, now: Record<string, unknown>, isAdmin: boolean, who: string): string[] {
  const was = prev?.film as Film | undefined, next = now.film as Film | undefined;
  if (!was || (was.by ? was.by === who : isAdmin)) return [];
  const gone = was.art ? next?.art !== cleanFilm(was)?.art : was.k === "drive" && !!next && next.k !== "drive";
  return !gone ? [] : [next && next.k !== "none" ? "replaced the moving picture" : "deleted the moving picture"];
}
