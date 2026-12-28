// Makes moving pictures in the background, where there is time to draw one, look at it and put it right.
import type { Config } from "@netlify/functions";
import { filmJob, saveJob, tidyJobs } from "../lib/film-job.mts";
import { makeFilm } from "../lib/film-make.mts";

export default async (req: Request) => {
  const { id } = (await req.json().catch(() => ({}))) as { id?: unknown };
  const job = await filmJob(String(id ?? ""));
  if (!job || job.state !== "new" || !job.ask) return; // unknown, or already being worked on
  const { at, ask } = job;
  await saveJob(String(id), { at, state: "drawing" });
  const made = await makeFilm(ask, (state) => saveJob(String(id), { at, state: state as "drawing" }));
  console.log("film", made.ok ? JSON.stringify([made.tokens, made.steps]) : made.why);
  await saveJob(String(id), made.ok ? { at, state: "done", art: made.art } : { at, state: "failed", why: made.why });
  await tidyJobs().catch(() => {});
};

export const config: Config = { path: "/film-studio", method: "POST", background: true };
