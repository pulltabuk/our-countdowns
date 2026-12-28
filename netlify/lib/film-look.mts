// Draws still frames of a moving picture on the server, so that the AI can look at what it made and put it right.
import { readFile } from "node:fs/promises";
import { FILM } from "./film-engine.js";
import { FONT } from "./film-font.mts";

type Node = [string, Record<string, string>, any];
type Box = [number, number, number, number] | null;

const BEZIER: Record<string, number[]> = { even: [0, 0, 1, 1], in: [0.42, 0, 1, 1], out: [0, 0, 0.58, 1], soft: [0.42, 0, 0.58, 1], spring: [0.3, 1.7, 0.5, 1] };
function eased(name: string, p: number) {
  if (p <= 0 || p >= 1 || name === "even") return Math.min(1, Math.max(0, p));
  const [a, b, c, d] = BEZIER[name], at = (u: number, m: number, n: number) => 3 * (1 - u) ** 2 * u * m + 3 * (1 - u) * u * u * n + u ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const u = (lo + hi) / 2; if (at(u, a, c) < p) lo = u; else hi = u; }
  return at(lo, b, d);
}
const join = (a: Box, b: Box): Box => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);

/** Roughly where a path goes: its end and control points. */
function pathBox(d: string): Box {
  let x = 0, y = 0, sx = 0, sy = 0, box: Box = null;
  const put = (a: number, b: number) => { box = join(box, [a, b, a, b]); };
  for (const [, cmd, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const v = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number), C = cmd.toUpperCase(), rel = cmd !== C;
    const step = ({ M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7 } as Record<string, number>)[C];
    if (C === "Z") { x = sx; y = sy; continue; }
    if (!step) continue;
    for (let i = 0; i + step <= v.length; i += step) {
      const ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === "H") x = ox + v[i];
      else if (C === "V") y = oy + v[i];
      else {
        if (C !== "A") for (let j = 0; j < step - 2; j += 2) put(ox + v[i + j], oy + v[i + j + 1]);
        x = ox + v[i + step - 2]; y = oy + v[i + step - 1];
      }
      put(x, y);
      if (C === "M" && i === 0) { sx = x; sy = y; }
    }
  }
  return box;
}
function through(t: string | undefined, b: Box): Box {
  if (!t || !b) return b;
  let pts = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]];
  for (const [, name, args] of [...t.matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)].reverse()) {
    const v = (args.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number);
    pts = pts.map(([x, y]) => {
      if (name === "translate") return [x + v[0], y + (v[1] || 0)];
      if (name === "scale") return [x * v[0], y * (v[1] ?? v[0])];
      const r = (v[0] * Math.PI) / 180, cx = v[1] || 0, cy = v[2] || 0;
      return [cx + (x - cx) * Math.cos(r) - (y - cy) * Math.sin(r), cy + (x - cx) * Math.sin(r) + (y - cy) * Math.cos(r)];
    });
  }
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
}
function boxOf([k, a, c]: Node): Box {
  const n = (s: string) => +(a[s] || 0);
  let b: Box = null;
  if (k === "g") b = (c as Node[]).reduce((s: Box, x) => join(s, boxOf(x)), null);
  else if (k === "rect") b = [n("x"), n("y"), n("x") + n("width"), n("y") + n("height")];
  else if (k === "circle") b = [n("cx") - n("r"), n("cy") - n("r"), n("cx") + n("r"), n("cy") + n("r")];
  else if (k === "ellipse") b = [n("cx") - n("rx"), n("cy") - n("ry"), n("cx") + n("rx"), n("cy") + n("ry")];
  else if (k === "polygon") { const v = a.points.match(/-?[\d.]+/g)!.map(Number); for (let i = 0; i + 1 < v.length; i += 2) b = join(b, [v[i], v[i + 1], v[i], v[i + 1]]); }
  else if (k === "path") b = pathBox(a.d);
  else if (k === "text") { const s = +(a["font-size"] || 16), w = String(c).length * s * 0.28; b = [n("x") - w, n("y") - s * 0.8, n("x") + w, n("y") + s * 0.2]; }
  else return boxOf(FILM.part([k, a]) as Node);
  return through(a.transform, b);
}

/** The picture as it stands t seconds in, as plain SVG elements. */
export function still(tree: Node[], t: number, fills: Map<string, string>, id: string): string {
  const ink = (v: string) => { if (!/ /.test(v)) return v; if (!fills.has(v)) fills.set(v, id + "-" + fills.size); return "url(#" + fills.get(v) + ")"; };
  const go = (nodes: Node[]): string => nodes.map((node) => {
    const [k, a, c] = node;
    if ((FILM.KIND as any)[k].part) return go([FILM.part(node) as Node]);
    if (k !== "g") {
      const s = Object.keys(a).filter((x) => k !== "text" || !/^(font-size|width)$/.test(x)).map((x) => " " + x + '="' + (x === "fill" ? ink(a[x]) : a[x]) + '"').join("") + (a.stroke ? ' stroke-linecap="round" stroke-linejoin="round"' : "");
      const size = k === "text" ? Math.min(+(a["font-size"] || 16), a.width ? +a.width / (Math.max(3, c.length) * 0.6) : 99) : 0;
      return "<" + k + (a.fill ? "" : ' fill="#2A2F55"') + s + (k === "text" ? ' paint-order="stroke" text-anchor="middle" font-family="Film" font-size="' + size.toFixed(1) + '">' + c + "</text>" : "/>");
    }
    if ((a.hide && t >= +a.hide + 0.12) || (a.show && t < +a.show + 0.12)) return "";
    let inner = go(c), fade = 1;
    const q = FILM.motion(a);
    if (q) {
      const at = (t - q.wait) / q.time;
      let p: number | null;
      if (q.n && at >= q.n) p = null; // stopped: back at its drawn place
      else if (q.way === "once") p = eased(q.ease, at);
      else if (at < 0) p = 0;
      else { const f = at % 1; p = eased(q.ease, q.way === "back" && Math.floor(at) % 2 ? 1 - f : f); }
      if (p !== null) {
        const mix = (s: (string | number)[]) => +s[0] + (+s[1] - +s[0]) * p!, box = q.about ? null : boxOf(["g", {}, c]);
        const px = q.about ? +q.about[0] : box ? (box[0] + box[2]) / 2 : 0, py = q.about ? +q.about[1] : box ? (box[1] + box[3]) / 2 : 0, f = (v: number) => v.toFixed(3);
        fade = Math.min(1, Math.max(0, mix(q.o)));
        inner = '<g transform="translate(' + f(mix([q.f[0], q.e[0]]) + px) + " " + f(mix([q.f[1], q.e[1]]) + py) + ") rotate(" + f(mix(q.r)) + ") scale(" + f(mix(q.s) || 0.001) + ") translate(" + f(-px) + " " + f(-py) + ')"' + (fade < 1 ? ' opacity="' + f(fade) + '"' : "") + ">" + inner + "</g>";
      }
    }
    return a.transform || a.opacity ? "<g" + (a.transform ? ' transform="' + a.transform + '"' : "") + (a.opacity ? ' opacity="' + a.opacity + '"' : "") + ">" + inner + "</g>" : inner;
  }).join("");
  return go(tree);
}

/** Six moments that tell the story: just after the start, then evenly up to a little past the last thing that happens. */
export function moments(tree: Node[]): number[] {
  let end = 0;
  const walk = (nodes: Node[]) => nodes.forEach(([k, a, c]) => {
    for (const s of ["show", "hide", "stop", "open"]) if (a[s]) end = Math.max(end, +a[s]);
    if (k === "g") { if (a.way === "once") end = Math.max(end, +(a.wait || 0) + +(a.time || 4)); walk(c); }
  });
  walk(tree);
  end = Math.min(26, Math.max(5, end));
  return [0.5, 0.22 * end, 0.42 * end, 0.62 * end, 0.82 * end, end + 1.2].map((x) => Math.round(x * 10) / 10);
}

let ready: Promise<any> | null = null;
/** One picture with the six moments side by side, two rows of three. */
export async function contactSheet(art: string): Promise<{ png: string; times: number[] }> {
  ready ||= (async () => {
    const lib = await import("@resvg/resvg-wasm");
    await lib.initWasm(await readFile(process.env.FILM_WASM || "node_modules/@resvg/resvg-wasm/index_bg.wasm"));
    return lib.Resvg;
  })();
  const Resvg = await ready, tree = FILM.read(art) as Node[], times = moments(tree), fills = new Map<string, string>(), W = 512, H = 320, gap = 8, bar = 26;
  const cells = times.map((t, i) => {
    const x = (i % 3) * (W + gap), y = Math.floor(i / 3) * (H + bar + gap);
    return '<svg x="' + x + '" y="' + (y + bar) + '" width="' + W + '" height="' + H + '" viewBox="0 0 320 200"><rect width="320" height="200" fill="#8FD3F4"/>' + still(tree, t, fills, "s") + '</svg><text x="' + (x + 6) + '" y="' + (y + 19) + '" font-family="Film" font-size="17" fill="#ffffff">' + t + " s</text>";
  }).join("");
  const w = 3 * W + 2 * gap, h = 2 * (H + bar) + gap;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '"><rect width="' + w + '" height="' + h + '" fill="#222222"/>' + FILM.defs(fills) + cells + "</svg>";
  const r = new Resvg(svg, { font: { fontBuffers: [Buffer.from(FONT, "base64")], defaultFontFamily: "Film" } });
  return { png: Buffer.from(r.render().asPng()).toString("base64"), times };
}
