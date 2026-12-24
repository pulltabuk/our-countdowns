import type { Config } from "@netlify/functions";
import ver from "../../public/version.json";

// Answers "which version is the newest?". A release can be kept quiet until a set moment ("from" in version.json): until
// then phones are told nothing is new, so no "new version" bar appears, while they still pick the new copy up silently.
export const announced = (ver: { v: string; from?: string }, now: number) => (ver.from && now < Date.parse(ver.from) ? "" : ver.v);

export default async () =>
  new Response(JSON.stringify({ v: announced(ver, Date.now()) }), {
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const config: Config = { path: "/version.json" };
