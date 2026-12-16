import type { AnnFont, Cell, ComponentCategory, DirKey, DrawTable, Fitting, IsoState, Layout, Meas, Seg, ViewMode } from "./iso-types";

export const ANN_FONTS: Record<AnnFont, { label: string; stack: string }> = {
  sans: { label: "IBM Plex Sans", stack: "'IBM Plex Sans', Arial, Helvetica, sans-serif" },
  arial: { label: "Arial / Helvetica", stack: "Arial, Helvetica, sans-serif" },
  condensed: { label: "Arial Narrow", stack: "'Arial Narrow', Arial, Helvetica, sans-serif" },
  mono: { label: "Monospace", stack: "'IBM Plex Mono', Menlo, Consolas, monospace" },
  serif: { label: "Serif", stack: "Georgia, 'Times New Roman', serif" },
  hand: { label: "Handwritten", stack: "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive" },
};
export const ANN_FONT_KEYS = Object.keys(ANN_FONTS) as AnnFont[];

export const STORAGE_KEY = "isoBuilder3";

export const DIRS: Record<DirKey, [number, number, number, string]> = {
  up: [0, 0, 1, "Up ↑"],
  down: [0, 0, -1, "Down ↓"],
  right: [1, 0, 0, "Right ↗"],
  left: [-1, 0, 0, "Left ↙"],
  back: [0, 1, 0, "Back ↖"],
  forward: [0, -1, 0, "Forward ↘"],
};
export const DIR_KEYS = Object.keys(DIRS) as DirKey[];
const ALIAS: Record<string, DirKey> = { u: "up", d: "down", l: "left", r: "right", b: "back", f: "forward", fwd: "forward" };
export const SIZES = [25, 40, 50, 65, 80, 100, 150, 200];
export const SUP = ["", "Anchor", "Slider 0-5mm", "Slider 5-10mm", "Connection", "End flange", "Steam supply flow meter"];
export const COMPONENT_CATALOG: Record<ComponentCategory, string[]> = {
  fitting: ["Tee", "Flange WN", "Flange SO", "Cap", "Elbow 90°", "Elbow 45°", "Reducer concentric", "Reducer eccentric"],
  valve: ["Gate", "Globe", "Ball", "Check", "Butterfly", "Plug", "Needle", "Diaphragm", "3-Way", "Y-Strainer", "Control", "Relief"],
  support: ["Anchor", "Guide", "Rest shoe", "Hanger", "Spring support"],
  equipment: ["Steam trap", "Flow meter", "Strainer", "Pump", "Heat exchanger"],
};
export const LET: Record<number, string> = { 100: "A", 80: "B", 65: "C" };
export const GAP_ROWS: [number, string, string][] = [
  [0, "Anchor", "Anchor"],
  [5, "0–5 mm", "0-5mm"],
  [10, "5–10 mm", "5-10mm"],
];

/** Exact isometric constants (30 degrees). */
export const ISO_C = Math.cos(Math.PI / 6);
export const ISO_T = Math.tan(Math.PI / 6);
export const ISO_S = Math.sin(Math.PI / 6);

export const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString();
export const r3 = (n: number) => Math.round(n * 1000) / 1000;

export const letterFor = (dn: number) => LET[dn] || "DN" + dn + "-";
export const gapKey = (s: string) => (s === "Anchor" ? 0 : s === "Slider 0-5mm" ? 5 : 10);
export function gapCode(s: Seg): string {
  if (!/^(Anchor|Slider)/.test(s.s)) return "";
  return letterFor(s.dn) + gapKey(s.s);
}

export function emptyState(): IsoState {
  return { title: "", sel: 0, segs: [], fittings: [], tb: { no: "", rev: "", by: "", date: "" }, tbl: [], tt: "", tabs: [], meas: [], ann: [], lm: "seg", pn: false, pl: true };
}

export function fixLive(st: IsoState) {
  st.tabs.forEach((b) => {
    if (!b.live && b.rows && b.rows[0] && b.rows[0][0] === "GAP" && b.rows[0].length === 7) {
      b.live = true;
      b.rows = [];
    }
  });
}

/** Fill in defaults on a raw state object (localStorage or undo snapshot). */
export function hydrate(raw: Partial<IsoState>): IsoState {
  const st = raw as IsoState;
  st.title = st.title || "";
  st.sel = st.sel | 0;
  st.tb = st.tb || { no: "", rev: "", by: "", date: "" };
  st.tbl = Array.isArray(st.tbl) ? st.tbl : [];
  st.tt = st.tt || "";
  st.tabs = Array.isArray(st.tabs) ? st.tabs : [];
  st.meas = Array.isArray(st.meas) ? st.meas : [];
  st.ann = Array.isArray(st.ann) ? st.ann : [];
  st.fittings = (Array.isArray(st.fittings) ? st.fittings : [])
    .map((f) => {
      if (!f || !Number.isInteger(f.node) || f.node < 0 || f.node > st.segs.length) return null;
      const old = f as Fitting & { type: string; category?: ComponentCategory };
      const legacy = old.type === "flange" || old.type === "valve";
      const category = old.category || (old.type === "valve" ? "valve" : "fitting");
      const type = old.type === "flange" ? "Flange WN" : old.type === "valve" ? "Gate" : old.type;
      if (!["fitting", "valve", "support", "equipment"].includes(category) || !type) return null;
      return { ...old, category, type, dn: +old.dn || 100, ...(legacy && old.type === "valve" ? { end: "flanged" as const } : {}) };
    })
    .filter((f): f is Fitting => f !== null);
  fixLive(st);
  if (st.tbl.length) {
    st.tabs.push({ t: st.tt || "Design criteria", x: 620, y: 60, cw: 110, rows: st.tbl.map((r) => [r.k, r.v]) });
    st.tbl = [];
    st.tt = "";
  }
  return st;
}

export function loadStored(): IsoState {
  try {
    const x = localStorage.getItem(STORAGE_KEY);
    if (x) {
      const p = JSON.parse(x);
      if (p && Array.isArray(p.segs)) return hydrate(p);
    }
  } catch {
    /* ignore */
  }
  return hydrate(emptyState());
}

/** Parse a project JSON file; throws on invalid. */
export function fromProjectJson(text: string): IsoState {
  const p = JSON.parse(text);
  if (!p || !Array.isArray(p.segs)) throw new Error("invalid");
  p.segs.forEach((s: Seg, i: number) => {
    if (!DIRS[s.d]) s.d = "up";
    s.l = +s.l || 0;
    s.dn = +s.dn || 100;
    s.s = SUP.includes(s.s) ? s.s : "";
    s.f = Number.isInteger(s.f) ? s.f : i;
  });
  const st: IsoState = {
    title: p.title || "",
    sel: 0,
    segs: p.segs,
    fittings: Array.isArray(p.fittings) ? p.fittings : [],
    tb: p.tb || { no: "", rev: "", by: "", date: "" },
    tbl: Array.isArray(p.tbl) ? p.tbl : [],
    tt: "",
    tabs: Array.isArray(p.tabs) ? p.tabs : [],
    meas: Array.isArray(p.meas) ? p.meas : [],
    ann: Array.isArray(p.ann) ? p.ann : [],
    lm: p.lm || "seg",
    pn: !!p.pn,
    pl: !!p.pl,
  };
  return hydrate(st);
}

export function nodes(st: IsoState): [number, number, number][] {
  const p: [number, number, number][] = [[0, 0, 0]];
  st.segs.forEach((s, i) => {
    const f = Math.min(Math.max(s.f | 0, 0), i);
    const v = DIRS[s.d] || DIRS.up;
    const b = p[f];
    p.push([b[0] + v[0] * s.l, b[1] + v[1] * s.l, b[2] + v[2] * s.l]);
  });
  return p;
}

/** Active start point. */
export function activePoint(st: IsoState): number {
  const n = st.segs.length;
  return st.pt !== undefined && st.pt >= 0 && st.pt <= n ? st.pt : n ? st.sel + 1 : 0;
}

export interface ParseResult {
  segs: Seg[];
  fitting?: Fitting;
  error: string | null;
}

export function parseCommand(st: IsoState, t: string, defaultSupport = ""): ParseResult {
  const componentCommand = t.trim().match(/^add\s+(.+)$/i);
  if (componentCommand) {
    const normalize = (s: string) => s.toLowerCase()
      .replace(/°/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const name = normalize(componentCommand[1]);
    const aliases: Record<string, [ComponentCategory, string]> = {
      tee: ["fitting", "Tee"],
      flange: ["fitting", "Flange WN"],
      "flange wn": ["fitting", "Flange WN"],
      "flange so": ["fitting", "Flange SO"],
      cap: ["fitting", "Cap"],
      "elbow 90": ["fitting", "Elbow 90°"],
      "elbow 45": ["fitting", "Elbow 45°"],
      "reducer concentric": ["fitting", "Reducer concentric"],
      "reducer eccentric": ["fitting", "Reducer eccentric"],
      valve: ["valve", "Gate"],
      gate: ["valve", "Gate"],
      globe: ["valve", "Globe"],
      ball: ["valve", "Ball"],
      check: ["valve", "Check"],
      butterfly: ["valve", "Butterfly"],
      plug: ["valve", "Plug"],
      needle: ["valve", "Needle"],
      diaphragm: ["valve", "Diaphragm"],
      "3 way": ["valve", "3-Way"],
      "y strainer": ["valve", "Y-Strainer"],
      control: ["valve", "Control"],
      relief: ["valve", "Relief"],
      anchor: ["support", "Anchor"],
      guide: ["support", "Guide"],
      "rest shoe": ["support", "Rest shoe"],
      hanger: ["support", "Hanger"],
      "spring support": ["support", "Spring support"],
      "steam trap": ["equipment", "Steam trap"],
      "flow meter": ["equipment", "Flow meter"],
      strainer: ["equipment", "Strainer"],
      pump: ["equipment", "Pump"],
      "heat exchanger": ["equipment", "Heat exchanger"],
    };
    const match = aliases[name];
    if (match) {
      const node = activePoint(st);
      const selectedSeg = node > 0 ? st.segs[node - 1] : st.segs.find((seg) => seg.f === node);
      if (match[0] === "valve" && !selectedSeg) {
        return { segs: [], error: "Select a pipe segment point before adding a valve." };
      }
      return {
        segs: [],
        fitting: {
          category: match[0],
          type: match[1],
          node,
          dn: selectedSeg?.dn || st.segs[st.sel]?.dn || 100,
          ...(match[0] === "valve" ? { end: "flanged" as const } : {}),
        },
        error: null,
      };
    }
  }
  const re = /from\s*(\d+)|(up|down|left|right|back|forward|fwd|u|d|l|r|b|f)\s*(\d*\.?\d+)\s*(?:m\b)?((?:\s*(?:@\s*\d+|[x×*]\s*\d+|[abc](?:0|5|10)\b|s(?:0|5|10)\b|anchor\b))*)|(;)/gi;
  const n = st.segs.length;
  const cs = st.segs[st.sel];
  const start = activePoint(st);
  let cur = start;
  let dn = cs ? cs.dn : 100;
  const out: Seg[] = [];
  let leftover = t;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    leftover = leftover.slice(0, m.index) + " ".repeat(m[0].length) + leftover.slice(m.index + m[0].length);
    if (m[5]) {
      cur = Math.min(start, n + out.length);
      continue;
    }
    if (m[1] !== undefined) {
      cur = Math.min(+m[1], n + out.length);
      continue;
    }
    let k = m[2].toLowerCase();
    k = ALIAS[k] || k;
    const md = m[4] || "";
    const dm = md.match(/@\s*(\d+)/);
    const rm = md.match(/[x×*]\s*(\d+)/);
    const cm = md.match(/\b([abc])(0|5|10)\b/i);
    const sm = md.match(/\b(?:(anchor)|s(0|5|10))\b/i);
    let sup = defaultSupport;
    if (cm) {
      const ltr = cm[1].toUpperCase();
      if (!dm) dn = ltr === "A" ? 100 : ltr === "B" ? 80 : 65;
      sup = cm[2] === "0" ? "Anchor" : cm[2] === "5" ? "Slider 0-5mm" : "Slider 5-10mm";
    } else if (sm) {
      const g = sm[1] ? "0" : sm[2];
      sup = g === "0" ? "Anchor" : g === "5" ? "Slider 0-5mm" : "Slider 5-10mm";
    }
    if (dm) dn = +dm[1];
    const rep = rm ? Math.min(Math.max(+rm[1], 1), 200) : 1;
    for (let r = 0; r < rep; r++) {
      out.push({ d: k as DirKey, l: r3(+m[3]), dn, s: sup, f: cur });
      cur = n + out.length;
    }
  }
  // Standalone "@DN" tokens are allowed only when attached to a move; anything else is unknown.
  const bad = leftover
    .split(/[,\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!t.trim()) return { segs: [], error: "Type a move first, e.g. up 5, right 10 @80" };
  if (bad.length) {
    return { segs: [], error: `Could not read "${bad.slice(0, 3).join(" ")}". Use a direction then metres, e.g. "left 2.5" or "from 3 up 4 @65".` };
  }
  if (!out.length) return { segs: [], error: "No moves found. Add a direction and a length, e.g. forward 5." };
  return { segs: out, error: null };
}

export function mapNodes(st: IsoState, fn: (n: number) => number) {
  st.meas = (st.meas || []).map((m) => ({ ...m, a: fn(m.a), b: fn(m.b) })).filter((m) => m.a >= 0 && m.b >= 0 && m.a !== m.b);
  st.fittings = (st.fittings || []).map((f) => ({ ...f, node: fn(f.node) })).filter((f) => f.node >= 0);
}

export function insertAfter(st: IsoState, i: number, seg: Seg) {
  mapNodes(st, (n) => (n >= i + 2 ? n + 1 : n));
  st.segs.forEach((s, j) => {
    if (j > i) {
      if (s.f >= i + 2) s.f++;
      else if (j === i + 1 && s.f === i + 1) s.f = i + 2;
    }
  });
  seg.f = i + 1;
  st.segs.splice(i + 1, 0, seg);
  st.sel = i + 1;
}

export function deleteSeg(st: IsoState) {
  const i = st.sel;
  const d = st.segs[i];
  if (!d) return;
  st.segs.forEach((s, j) => {
    if (j > i) {
      if (s.f === i + 1) s.f = d.f;
      else if (s.f > i + 1) s.f--;
    }
  });
  st.segs.splice(i, 1);
  mapNodes(st, (n) => (n === i + 1 ? -1 : n > i + 1 ? n - 1 : n));
  st.sel = Math.max(0, Math.min(i, st.segs.length - 1));
}

/** Delete multiple segments cleanly (highest index first) so downstream nodes & measurements stay intact. */
export function deleteSegs(st: IsoState, indices: number[]) {
  const uniq = [...new Set(indices)].filter((i) => i >= 0 && i < st.segs.length).sort((a, b) => b - a);
  if (!uniq.length) return;
  for (const idx of uniq) {
    st.sel = idx;
    deleteSeg(st);
  }
  st.sel = Math.max(0, Math.min(uniq[uniq.length - 1], st.segs.length - 1));
}

/**
 * Split segment `i` into consecutive segments with `lengths` (same direction & DN),
 * preserving the original end-point support on the final piece and keeping all
 * downstream branches and measurements anchored at the same 3D coordinates.
 */
export function splitSeg(st: IsoState, i: number, lengths: number[], innerSupport = "") {
  const orig = st.segs[i];
  const parts = lengths.map((l) => r3(l)).filter((l) => l > 0);
  if (!orig || parts.length < 2) return;
  const delta = parts.length - 1;
  mapNodes(st, (n) => (n >= i + 1 ? n + delta : n));
  st.segs.forEach((s, j) => {
    if (j > i && s.f >= i + 1) s.f += delta;
  });
  const created: Seg[] = parts.map((l, k) => ({
    d: orig.d,
    l,
    dn: orig.dn,
    s: k === parts.length - 1 ? orig.s : innerSupport,
    f: k === 0 ? orig.f : i + k,
    ...(orig.hl ? { hl: true } : {}),
  }));
  st.segs.splice(i, 1, ...created);
  st.sel = i + delta;
}

/** Straight-run grouping: only collinear segments sharing direction AND DN. */
export function runInfo(st: IsoState, i: number): { end: number; tot: number } | null {
  const g = st.segs;
  const s = g[i];
  const same = (a: Seg, b: Seg) => a.d === b.d && a.dn === b.dn;
  if (i > 0 && s.f === i && same(g[i - 1], s)) return null;
  let j = i;
  let tot = s.l;
  while (j + 1 < g.length && g[j + 1].f === j + 1 && same(g[j + 1], g[j])) {
    j++;
    tot += g[j].l;
  }
  return { end: j + 1, tot: r3(tot) };
}

export interface MeasInfo {
  d: number;
  p: number | null;
  c: string;
  multi: boolean;
}

/** Straight + along-pipe distance (through the lowest common ancestor). */
export function measInfo(st: IsoState, m: Meas, N = nodes(st)): MeasInfo {
  const a = N[m.a];
  const b = N[m.b];
  if (!a || !b) return { d: 0, p: null, c: "", multi: false };
  const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const up = (n: number) => {
    const o: Record<number, number> = {};
    const order: number[] = [];
    let k = n;
    let L = 0;
    o[k] = 0;
    order.push(k);
    while (k > 0) {
      const s = st.segs[k - 1];
      L += s.l;
      k = Math.min(s.f | 0, k - 1);
      o[k] = L;
      order.push(k);
    }
    return { o, order };
  };
  const ua = up(m.a);
  const ub = up(m.b);
  let p: number | null = null;
  for (const k of ub.order) {
    if (k in ua.o) {
      p = ua.o[k] + ub.o[k];
      break;
    }
  }
  const c = ["E", "N", "Up"].map((nm, i) => (Math.abs(e[i]) > 1e-9 ? nm + " " + fmt(e[i]) : "")).filter(Boolean);
  return { d: r3(Math.hypot(e[0], e[1], e[2])), p: p === null ? null : r3(p), c: c.join(", "), multi: c.length > 1 };
}

/** DN sizes that carry anchors or sliders (descending). */
export function gapDns(st: IsoState): number[] {
  const s = new Set<number>();
  st.segs.forEach((g) => {
    if (gapCode(g)) s.add(g.dn);
  });
  return [...s].sort((a, b) => b - a);
}

export function gapCounts(st: IsoState): Record<string, number> {
  const g: Record<string, number> = {};
  st.segs.forEach((s) => {
    if (gapCode(s)) {
      const k = s.dn + "_" + gapKey(s.s);
      g[k] = (g[k] || 0) + 1;
    }
  });
  return g;
}

export function liveRows(st: IsoState): Cell[][] {
  const dns = gapDns(st);
  const cols = dns.length ? dns : [100, 80, 65];
  const g = gapCounts(st);
  return [
    ["GAP", ...cols.flatMap((d) => ["DN" + d, "QTY"])],
    ...GAP_ROWS.map(([k, , lbl]) => [lbl, ...cols.flatMap((d) => [letterFor(d) + k, g[d + "_" + k] || 0])]),
  ];
}

export const rowsOf = (st: IsoState, b: DrawTable) => (b.live ? liveRows(st) : b.rows);

export function takeoff(st: IsoState) {
  const by: Record<number, number> = {};
  const sup: Record<string, number> = {};
  const fittings: Record<string, number> = {};
  let tot = 0;
  st.segs.forEach((s) => {
    by[s.dn] = (by[s.dn] || 0) + s.l;
    tot += s.l;
    if (s.s) sup[s.s] = (sup[s.s] || 0) + 1;
  });
  (st.fittings || []).forEach((f) => {
    const k = `${f.type} DN${f.dn}`;
    fittings[k] = (fittings[k] || 0) + 1;
  });
  const dns = Object.keys(by).map(Number).sort((a, b) => a - b);
  return { by, sup, fittings, tot, dns };
}

export const proj = (p: [number, number, number]): [number, number] => [(p[0] - p[1]) * ISO_C, -((p[0] + p[1]) * ISO_S + p[2])];

export const project = (
  p: [number, number, number],
  mode: ViewMode = "iso",
  camera?: { yaw?: number; pitch?: number },
): [number, number] => {
  if (mode === "plan") return [p[0], -p[1]];
  if (mode === "front") return [p[0], -p[2]];
  if (mode === "side") return [p[1], -p[2]];
  if (mode === "live") {
    const yaw = camera?.yaw ?? -Math.PI / 4;
    const pitch = camera?.pitch ?? Math.PI / 6;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    return [p[0] * cy + p[1] * sy, p[0] * sy * sp - p[1] * cy * sp - p[2] * cp];
  }
  return proj(p);
};

export const W = 900;
export const H = 620;

export function computeLayout(st: IsoState, mode: ViewMode = "iso", camera?: { yaw?: number; pitch?: number }): Layout {
  const pad = 70;
  const N = nodes(st);
  const S = N.map((p) => project(p, mode, camera));
  const xs = S.map((a) => a[0]);
  const ys = S.map((a) => a[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const sc = Math.min((W - 2 * pad) / Math.max(x1 - x0, 1), (H - 2 * pad) / Math.max(y1 - y0, 1), 60);
  const ox = W / 2 - ((x0 + x1) / 2) * sc;
  const oy = H / 2 - ((y0 + y1) / 2) * sc;
  const tb = st.tb;
  const hasTb = !!(tb.no || tb.rev || tb.by || tb.date);
  const F = hasTb ? 96 + 24 : 0;
  return { W, H, F, FH: H + F, ox, oy, sc, N, S };
}

export const ptOf = (L: Layout, i: number): [number, number] => [L.ox + L.S[i][0] * L.sc, L.oy + L.S[i][1] * L.sc];

export const gridStep = (sc: number) => (sc >= 14 ? sc : sc * 5);

const ISO_AXES: [number, number][] = [
  [0, 1],
  [ISO_C, -ISO_S],
  [ISO_C, ISO_S],
];

/**
 * Snap a measurement offset vector (vx, vy) onto the closest non-parallel isometric
 * grid axis at an integer grid-step multiple so dimension and extension lines align
 * directly on the isometric grid.
 */
export function snapMeasOffset(
  A: [number, number],
  B: [number, number],
  vx: number,
  vy: number,
  sc: number,
): [number, number] {
  const step = gridStep(sc);
  const dx = B[0] - A[0];
  const dy = B[1] - A[1];
  const Ln = Math.hypot(dx, dy) || 1;
  const u: [number, number] = [dx / Ln, dy / Ln];

  // Exclude any grid axis nearly parallel to the measured segment itself
  const candidates = ISO_AXES.filter((ax) => Math.abs(ax[0] * u[0] + ax[1] * u[1]) < 0.92);
  const axes = candidates.length ? candidates : ISO_AXES;

  const mag = Math.hypot(vx, vy);
  let bestAxis = axes[0];
  if (mag > 0.001) {
    let bestScore = -1;
    for (const ax of axes) {
      const score = Math.abs((vx * ax[0] + vy * ax[1]) / mag);
      if (score > bestScore) {
        bestScore = score;
        bestAxis = ax;
      }
    }
  }

  const projDist = vx * bestAxis[0] + vy * bestAxis[1];
  const snapped = Math.round(projDist / step) * step;
  const dist = snapped === 0 ? (projDist >= 0 ? step : -step) : snapped;
  return [Math.round(bestAxis[0] * dist * 100) / 100, Math.round(bestAxis[1] * dist * 100) / 100];
}

export function tableSize(st: IsoState, b: DrawTable) {
  const rr = rowsOf(st, b);
  const cols = Math.max(1, ...rr.map((r) => r.length));
  const cw = b.cw || 100;
  const rh = 18;
  return { rr, cols, cw, rh, w: cols * cw, h: (rr.length + 1) * rh };
}

export const slug = (st: IsoState) => (st.title || "pipework-iso").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "pipework-iso";

export const snapshot = (st: IsoState) => JSON.stringify(st, (k, v) => (k === "pt" || k === "sel" ? undefined : v));
