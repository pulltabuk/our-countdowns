// TEMPORARY: lets the developer confirm the drawing service works on the live site before the feature is announced.
// It can be used a dozen times in total and is removed in the next release.
import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";
import { drawArt } from "../lib/draw.mts";

export default async (req: Request) => {
  const s = getStore({ name: "countdowns", consistency: "strong" });
  const used = Number(await s.get("drawtest")) || 0;
  if (used >= 12) return Response.json({ error: "used up" }, { status: 410 });
  await s.set("drawtest", String(used + 1));
  const q = (new URL(req.url).searchParams.get("q") || "").slice(0, 80);
  const t0 = Date.now();
  const drawn = await drawArt(q);
  return Response.json({ ...drawn, ms: Date.now() - t0, gateway: !!process.env.ANTHROPIC_BASE_URL });
};

export const config: Config = { path: "/t-draw-8k2v9q" };
