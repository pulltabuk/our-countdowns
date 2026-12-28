// A moving picture being made. The request is kept as a small job; the background function works on it and leaves the result
// there for the phone to collect.
import { getStore } from "@netlify/blobs";
import { randomBytes } from "node:crypto";
import type { Ask } from "./film-make.mts";

export type Job = { at: number; state: "new" | "drawing" | "checking" | "done" | "failed"; ask?: Ask; art?: string; why?: string };
const store = () => getStore({ name: "countdowns", consistency: "strong" });
const key = (id: string) => "film-job/" + id;
const known = (id: string) => /^[0-9a-f]{40}$/.test(id);

export const filmJob = async (id: string) => (known(id) ? ((await store().get(key(id), { type: "json" })) as Job | null) : null);
export const saveJob = (id: string, job: Job) => store().setJSON(key(id), job);

/** Puts a request in and sets the background function going. The id cannot be guessed, and only a waiting job is worked on. */
export async function startFilm(ask: Ask, here: string): Promise<string | null> {
  const id = randomBytes(20).toString("hex");
  await saveJob(id, { at: Date.now(), state: "new", ask });
  const r = await fetch(new URL("/film-studio", here), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
  if (!r || !r.ok) { console.error("film studio did not start", r && r.status); return null; }
  return id;
}

/** Clears away jobs from earlier days. */
export async function tidyJobs() {
  const s = store(), { blobs } = await s.list({ prefix: "film-job/" });
  for (const { key: k } of blobs) {
    const job = (await s.get(k, { type: "json" }).catch(() => null)) as Job | null;
    if (!job || Date.now() - job.at > 864e5) await s.delete(k);
  }
}
