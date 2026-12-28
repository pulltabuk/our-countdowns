// A drawn poster picture is a handful of plain SVG shapes. Whatever arrives (from the AI, or from a phone when an
// event is saved) is never trusted: it is taken apart and rebuilt from scratch, keeping only simple shapes, a fixed
// list of attributes with strictly checked values, and colours chosen from the app's own palette. Nothing that could
// run code, load anything or style the page can survive. The app applies the same filter again before showing it.

const CLASSES = new Set(["sk", "ry", "sn", "fa", "mi", "dk", "cr", "ac"]);
const NUM = /^-?\d{1,4}(?:\.\d{1,3})?$/;
const CHECK: Record<string, RegExp> = {
  d: /^[MmLlHhVvCcSsQqTtAaZz0-9eE\s,.+-]{1,2400}$/,
  points: /^[0-9\s,.-]{1,800}$/,
  transform: /^(?:\s*(?:translate|rotate|scale)\(\s*-?\d{1,4}(?:\.\d{1,3})?(?:[\s,]+-?\d{1,4}(?:\.\d{1,3})?){0,2}\s*\)){1,3}\s*$/,
  x: NUM, y: NUM, width: NUM, height: NUM, cx: NUM, cy: NUM, r: NUM, rx: NUM, ry: NUM,
  opacity: /^(?:0|1|0?\.\d{1,2})$/,
};
const SHAPES: Record<string, { allow: string[]; need: string[] }> = {
  g: { allow: ["transform", "opacity"], need: [] },
  path: { allow: ["class", "d", "opacity", "transform"], need: ["d"] },
  rect: { allow: ["class", "x", "y", "width", "height", "rx", "ry", "opacity", "transform"], need: ["width", "height"] },
  circle: { allow: ["class", "cx", "cy", "r", "opacity", "transform"], need: ["r"] },
  ellipse: { allow: ["class", "cx", "cy", "rx", "ry", "opacity", "transform"], need: ["rx", "ry"] },
  polygon: { allow: ["class", "points", "opacity", "transform"], need: ["points"] },
};

/** A still poster picture. */
export function sanitizeArt(raw: unknown, maxLen = 9000, maxShapes = 140): string {
  const src = String(raw ?? "").slice(0, 40000);
  const tagRe = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z_:][-a-zA-Z0-9_:.]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)\s*>/g;
  const open: boolean[] = []; // for each <g> met: was it kept?
  let out = "", shapes = 0, m: RegExpExecArray | null;
  while ((m = tagRe.exec(src))) {
    const closing = !!m[1], tag = m[2].toLowerCase(), spec = SHAPES[tag];
    if (!spec) continue;
    if (closing) {
      if (tag === "g" && open.length && open.pop()) out += "</g>";
      continue;
    }
    const got: Record<string, string> = {};
    const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let a: RegExpExecArray | null;
    while ((a = attrRe.exec(m[3]))) {
      const name = a[1].toLowerCase(), value = (a[2] ?? a[3] ?? "").replace(/\s+/g, " ").trim();
      if (name in got) continue;
      if (!spec.allow.includes(name)) continue;
      if (name === "class" ? CLASSES.has(value) : CHECK[name].test(value)) got[name] = value;
    }
    const attrs = Object.keys(got).map((k) => " " + k + '="' + got[k] + '"').join("");
    if (tag === "g") {
      if (m[4]) continue; // an empty group
      const keep = open.length < 4 && out.length + attrs.length + 8 < maxLen;
      open.push(keep);
      if (keep) out += "<g" + attrs + ">";
      continue;
    }
    if (spec.need.some((n) => !(n in got))) continue;
    const piece = "<" + tag + (got.class ? "" : ' class="mi"') + attrs + "/>";
    if (shapes >= maxShapes || out.length + piece.length + open.length * 4 > maxLen) break;
    out += piece;
    shapes++;
  }
  while (open.length) if (open.pop()) out += "</g>";
  return shapes ? out : "";
}

export const countShapes = (art: string) => (art.match(/<(?:path|rect|circle|ellipse|polygon) /g) || []).length;

// The brief the AI works from. The format rules are strict because the filter above removes anything else.
export const ART_BRIEF = `You draw small poster pictures for a couple's countdown app, in the flat, bold style of a 1930s travel poster: a few large simple shapes, strong silhouettes, and layered depth (sky, distance, middle ground, foreground). No outlines and no fine detail.

The person gives a few words describing the picture they want. Draw that subject so it is recognisable at a glance, even when the poster is shown only about 60 pixels wide. If they name several things (for example "tower block with a sun"), include each of them.

Your output is inserted directly inside an existing <svg viewBox="0 0 120 160"> (portrait: x runs 0 to 120, y runs 0 to 160, y grows downward). The app deletes anything that breaks the rules below, so follow them exactly:

- Reply with SVG elements only. No <svg> wrapper, no markdown fences, no words before or after.
- Elements you may use: <rect>, <circle>, <ellipse>, <polygon>, <path>, and <g> to group.
- Attributes you may use: the geometry ones (x y width height rx ry cx cy r points d), transform (translate, rotate and scale only), opacity, and class.
- Colour comes only from class, one class per shape. The app tints these tones to match each event's colour theme, so think in tones rather than hues:
    sk  the palest tone, used for the sky (the canvas is already filled with it)
    ry  a pale tone slightly stronger than the sky: sun rays, clouds, haze
    fa  a mid tone: distant hills, far buildings
    mi  a mid-dark tone: nearer shapes, water, figures
    dk  the darkest tone: foreground silhouettes, or a night sky
    cr  cream: highlights, snow, sails, daytime windows, paths
    sn  warm yellow: sun, moon, lamps, lit windows
    ac  red-orange accent, used sparingly: a flag, a roof, a boat hull
- No stroke, fill or style attributes, no gradients, no text, no images. Draw a line as a thin filled shape.
- Cover the canvas all the way down to y=160 with ground, water or a floor. Keep the main subject large and roughly centred, between x=8 and x=112, and give it strong contrast against what is behind it.
- Stay compact: about 15 to 40 elements, and at most one decimal place in any number.

For a sense of the format and the level of detail only (do not reuse this composition), "lighthouse at sunset" could be:
<circle class="sn" cx="34" cy="64" r="20"/><path class="ry" d="M0 78h120v10H0z"/><path class="mi" d="M0 96h120v64H0z"/><path class="fa" d="M0 104h120v4H0zM0 118h120v3H0z"/><path class="dk" d="M52 160l8-34h34l10 34z"/><path class="cr" d="M68 60h18l4 68H64z"/><path class="ac" d="M67 78h20l1 14H66zM65 108h24l1 12H64z"/><path class="dk" d="M64 52h26v8H64zM70 40h14v12H70z"/><path class="sn" d="M73 43h8v7h-8z"/><path class="dk" d="M68 40l9-9 9 9z"/>`;
