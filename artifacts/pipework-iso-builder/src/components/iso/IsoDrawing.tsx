import type { ReactNode } from "react";
import type { IsoState, Layout, Tool, View } from "@/lib/iso-types";
import { ANN_FONTS, ISO_C, ISO_S, ISO_T, activePoint, fmt, gapCode, gridStep, measInfo, ptOf, tableSize } from "@/lib/iso-engine";

export interface Pal {
  paper: string;
  bg: string;
  ink: string;
  mute: string;
  line: string;
  pipe: string;
  dim: string;
  grid: string;
  sel: string;
  anchor: string;
  slider: string;
}

export const APP_PAL: Pal = {
  paper: "var(--iso-paper)",
  bg: "var(--iso-bg)",
  ink: "var(--iso-ink)",
  mute: "var(--iso-mute)",
  line: "var(--iso-line)",
  pipe: "var(--iso-pipe)",
  dim: "var(--iso-dim)",
  grid: "var(--iso-grid)",
  sel: "var(--iso-sel)",
  anchor: "var(--iso-anchor)",
  slider: "var(--iso-slider)",
};

export const EXPORT_PAL: Pal = {
  paper: "#ffffff",
  bg: "#f3f4f6",
  ink: "#1d1d1b",
  mute: "#6b6b66",
  line: "#cfd3d9",
  pipe: "#d62828",
  dim: "#1d5fd1",
  grid: "#e3e3dc",
  sel: "#f59f00",
  anchor: "#7b3fe4",
  slider: "#f5b700",
};

export const MEAS_DEFAULT = "#16a34a";
export const ANN_DEFAULT = "#d97706";

interface Props {
  st: IsoState;
  L: Layout;
  pal: Pal;
  exportMode?: boolean;
  tool?: Tool;
  pend?: number | null;
  msel?: number | null;
  asel?: number | null;
  multi?: number[];
  desel?: boolean;
  view?: View;
  fontFamily: string;
  svgRef?: React.Ref<SVGSVGElement>;
}

export function IsoDrawing({ st, L, pal, exportMode = false, tool = null, pend = null, msel = null, asel = null, multi = [], desel = false, view, fontFamily, svgRef }: Props) {
  const { W, H, FH, ox, oy, sc } = L;
  const P = (i: number) => ptOf(L, i);
  const vz = exportMode || !view ? { z: 1, x: 0, y: 0 } : view;
  const showSel = !exportMode && !desel;
  const mode = vz.mode || "iso";

  // Isometric grid with exact 30-degree geometry
  const step = gridStep(sc);
  let gd = "";
  if (mode === "iso" || mode === "live") {
    const dx = ISO_C * step;
    for (let x = -W + (((ox + W) % dx) + dx) % dx; x <= 2 * W; x += dx) gd += `M${x.toFixed(2)} ${-H}V${2 * H}`;
    const o1 = oy + ISO_T * ox;
    const o2 = oy - ISO_T * ox;
    const NN = Math.ceil((2 * W + 3 * H) / step) + 2;
    for (let k = -NN; k <= NN; k++) {
      const c = o1 + k * step;
      const d = o2 + k * step;
      gd += `M${-W} ${(c + ISO_T * W).toFixed(2)}L${2 * W} ${(c - 2 * ISO_T * W).toFixed(2)}`;
      gd += `M${-W} ${(d - ISO_T * W).toFixed(2)}L${2 * W} ${(d + 2 * ISO_T * W).toFixed(2)}`;
    }
  } else {
    for (let x = -W; x <= 2 * W; x += step) gd += `M${x.toFixed(2)} ${-H}V${2 * H}`;
    for (let y = -H; y <= 2 * H; y += step) gd += `M${-W} ${y.toFixed(2)}H${2 * W}`;
  }

  const halo = (x: number, y: number, c: string, t: string, fs = 11, fw = 700, an: "middle" | "start" | "end" = "middle", extra: Record<string, unknown> = {}) => (
    <text x={x} y={y} textAnchor={an} fontSize={fs} fontWeight={fw} fill={c} stroke={pal.paper} strokeWidth={4} paintOrder="stroke" {...extra}>
      {t}
    </text>
  );

  const showPn = !!st.pn || tool === "meas";
  const multiSet = multi.length ? new Set(multi) : null;
  const segEls: ReactNode[] = [];
  const labels: ReactNode[] = [];
  st.segs.forEach((s, i) => {
    const a = P(Math.min(s.f | 0, i));
    const b = P(i + 1);
    const on = showSel && (multiSet ? multiSet.has(i) : i === st.sel);
    const w = Math.max(2, Math.min(5, s.dn / 32));
    const L1 = fmt(s.l) + " m";
    const show = !!st.pl && !s.hl;
    segEls.push(
      <g key={"s" + i} className="iso-seg">
        {on && <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={pal.sel} strokeOpacity={0.4} strokeWidth={w + 8} strokeLinecap="round" />}
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={pal.pipe} strokeWidth={w} strokeLinecap="round" />
        {!exportMode && <line data-i={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="transparent" strokeWidth={16} style={{ cursor: "pointer" }} />}
        {!exportMode && (
          <text x={(a[0] + b[0]) / 2 + 10} y={(a[1] + b[1]) / 2 + 7} fontSize={10} fontWeight={600} fill={pal.ink} stroke={pal.paper} strokeWidth={3} paintOrder="stroke" className="iso-dn" style={{ opacity: on ? 1 : 0, pointerEvents: "none" }}>
            Ø{s.dn}
          </text>
        )}
      </g>,
    );
    if (show) {
      const ddx = b[0] - a[0], ddy = b[1] - a[1], du = Math.hypot(ddx, ddy) || 1;
      let nx = -ddy / du, ny = ddx / du;
      if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) { nx = -nx; ny = -ny; }
      const dd = ((L1.length * 6) / 2) * Math.abs(nx) + 6 * Math.abs(ny) + 6;
      labels.push(
        <text key={"l" + i} x={(a[0] + b[0]) / 2 + nx * dd + (s.lx || 0)} y={(a[1] + b[1]) / 2 + ny * dd + (s.ly || 0) + 3.5} textAnchor="middle" fontSize={10} fontWeight={600} fill={pal.dim} stroke={pal.paper} strokeWidth={3} paintOrder="stroke" className="tnum" data-hl={exportMode ? undefined : i} data-lb={exportMode ? undefined : i} style={exportMode ? undefined : { cursor: "move" }}>
          {!exportMode && <title>Click to hide, drag to move</title>}
          {L1}
        </text>,
      );
    }
  });

  const s0 = P(0);
  const markers: ReactNode[] = st.segs.map((s, i) => {
    const e = P(i + 1);
    const c = gapCode(s);
    let sym: ReactNode;
    if (s.s === "Anchor") sym = <rect x={e[0] - 6} y={e[1] - 6} width={12} height={12} fill={pal.anchor} />;
    else if (/^Slider/.test(s.s)) sym = <rect x={e[0] - 3} y={e[1] - 8} width={6} height={16} fill={pal.slider} />;
    else if (s.s === "Connection") sym = <rect x={e[0] - 6} y={e[1] - 6} width={12} height={12} fill={pal.dim} />;
    else if (s.s === "End flange") sym = <rect x={e[0] - 3} y={e[1] - 9} width={6} height={18} fill={pal.ink} />;
    else if (s.s === "Steam supply flow meter") sym = <circle cx={e[0]} cy={e[1]} r={9} fill={pal.dim} stroke={pal.ink} strokeWidth={1.2} />;
    else sym = <circle cx={e[0]} cy={e[1]} r={3} fill={pal.pipe} />;
    const isVert = s.d === "up" || s.d === "down";
    return (
      <g key={"m" + i}>
        {sym}
        {showPn && <text x={e[0] + 8} y={e[1] + 17} fontSize={10} fill={pal.mute}>{i + 1}</text>}
        {c && (
          <text
            x={isVert ? e[0] + 10 : e[0]}
            y={isVert ? e[1] + 4 : e[1] - 12}
            fontSize={10.5}
            fontWeight={700}
            fill={pal.ink}
            textAnchor={isVert ? "start" : "middle"}
            stroke={pal.paper}
            strokeWidth={3}
            paintOrder="stroke"
          >
            {c}
          </text>
        )}
      </g>
    );
  });

  const fittingEls: ReactNode[] = (st.fittings || []).map((f, i) => {
    const segIndex = f.node > 0 ? f.node - 1 : st.segs.findIndex((seg) => seg.f === f.node);
    const seg = st.segs[segIndex];
    if (f.node >= L.N.length || (f.category === "valve" && !seg)) return null;
    const nodePoint = P(f.node);
    const start = seg ? P(Math.min(seg.f | 0, segIndex)) : nodePoint;
    const end = seg ? P(segIndex + 1) : nodePoint;
    const dx = end[0] - start[0], dy = end[1] - start[1];
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length, uy = dy / length;
    const stack = (st.fittings || []).slice(0, i).filter((other) => other.node === f.node).length;
    const isValve = f.category === "valve";
    const base = isValve ? [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2] : nodePoint;
    const x = base[0] - ux * stack * 18;
    const y = base[1] - uy * stack * 18;
    const isFlange = f.type.toLowerCase().includes("flange");
    const isSupport = f.category === "support";
    const isEquipment = f.category === "equipment";
    const short = f.type.replace("Reducer ", "RED ").replace("concentric", "CON").replace("eccentric", "ECC").replace("Elbow ", "ELB ").replace("Flange ", "FL ").replace("°", "").slice(0, 5).toUpperCase();
    return (
      <g key={`f${i}`} data-testid={exportMode ? undefined : `fitting-${f.type}-${i}`}>
        <title>{`${f.type} · DN${f.dn}${isValve ? ` · ${f.end || "flanged"}` : ` · PT ${f.node}`}`}</title>
        <g transform={`translate(${x} ${y}) rotate(${angle})`} fill={pal.paper} stroke={pal.ink} strokeWidth={1.6} strokeLinejoin="round">
          {isValve ? (
            <>
              {(f.end || "flanged") === "flanged" ? (
                <>
                  <line x1={-15} y1={-10} x2={-15} y2={10} strokeWidth={2.5} />
                  <line x1={15} y1={-10} x2={15} y2={10} strokeWidth={2.5} />
                </>
              ) : (
                <>
                  <line x1={-13} y1={-8} x2={-13} y2={8} strokeDasharray={f.end === "threaded" ? "2 2" : undefined} strokeWidth={f.end === "welded" ? 2.5 : 1.5} />
                  <line x1={13} y1={-8} x2={13} y2={8} strokeDasharray={f.end === "threaded" ? "2 2" : undefined} strokeWidth={f.end === "welded" ? 2.5 : 1.5} />
                </>
              )}
              <path d="M-12,-8 L0,0 L-12,8 Z M12,-8 L0,0 L12,8 Z" />
              <line x1={0} y1={0} x2={0} y2={-10} />
              <circle cx={0} cy={-12} r={2.2} />
            </>
          ) : isFlange ? (
            <>
              <line x1={-4} y1={-10} x2={-4} y2={10} strokeWidth={2.5} />
              <line x1={4} y1={-10} x2={4} y2={10} strokeWidth={2.5} />
            </>
          ) : isSupport ? (
            <path d="M0,-7 L8,7 L-8,7 Z" />
          ) : isEquipment ? (
            f.type === "Pump" ? (
              <>
                <circle cx={0} cy={0} r={10} />
                <circle cx={-1} cy={0} r={6.5} fill="none" />
                <path d="M-1,-6.5 L7,-10 L13,-6 L13,6 L7,10 L-1,6.5 Z" />
                <line x1={-10} y1={0} x2={-16} y2={0} />
                <line x1={10} y1={0} x2={16} y2={0} />
                <path d="M-5,-1 L2,-6 L2,6 Z" fill={pal.ink} stroke="none" />
              </>
            ) : f.type === "Flow meter" ? (
              <>
                <line x1={-17} y1={0} x2={17} y2={0} />
                <rect x={-10} y={-8} width={20} height={16} rx={2} />
                <line x1={-6} y1={5} x2={6} y2={-5} />
                <path d="M3,-6 L7,-6 L7,-2" fill="none" />
              </>
            ) : f.type === "Steam trap" ? (
              <>
                <line x1={-17} y1={0} x2={-8} y2={0} />
                <line x1={8} y1={0} x2={17} y2={0} />
                <path d="M-8,-7 L8,-7 L12,0 L8,7 L-8,7 Z" />
                <path d="M-5,-3 C-1,1 1,-1 5,-5" fill="none" />
                <circle cx={-3} cy={4} r={1.5} fill={pal.ink} stroke="none" />
              </>
            ) : f.type === "Strainer" ? (
              <>
                <line x1={-17} y1={0} x2={-11} y2={0} />
                <line x1={11} y1={0} x2={17} y2={0} />
                <path d="M-11,-8 L11,-8 L7,7 L-7,7 Z" />
                <line x1={-6} y1={-5} x2={6} y2={-5} />
                <line x1={-5} y1={-1} x2={5} y2={-1} />
                <line x1={-4} y1={3} x2={4} y2={3} />
              </>
            ) : f.type === "Heat exchanger" ? (
              <>
                <line x1={-21} y1={0} x2={-15} y2={0} />
                <line x1={15} y1={0} x2={21} y2={0} />
                <rect x={-15} y={-9} width={30} height={18} rx={9} />
                <line x1={-10} y1={-5} x2={10} y2={5} />
                <line x1={-10} y1={5} x2={10} y2={-5} />
                <circle cx={-15} cy={0} r={2} fill={pal.paper} />
                <circle cx={15} cy={0} r={2} fill={pal.paper} />
              </>
            ) : (
              <circle r={8} />
            )
          ) : (
            <rect x={-10} y={-7} width={20} height={14} rx={2} />
          )}
          {!isValve && !isFlange && !isEquipment && <text x={0} y={2.5} textAnchor="middle" fontSize={6.8} fontWeight={700} fill={pal.ink} stroke="none">{short}</text>}
        </g>
        <text x={x + 8} y={y - 10} fontSize={9} fontWeight={700} fill={pal.ink} stroke={pal.paper} strokeWidth={3} paintOrder="stroke">
          {f.type} DN{f.dn}
        </text>
      </g>
    );
  });

  // Measurements
  const N = L.N;
  const measEls: ReactNode[] = [];
  st.meas.forEach((m, mi) => {
    if (m.h || m.a >= N.length || m.b >= N.length) return;
    const GC = m.c || MEAS_DEFAULT;
    const A = P(m.a), B = P(m.b);
    const ddx = B[0] - A[0], ddy = B[1] - A[1], Ln = Math.hypot(ddx, ddy);
    const u = Ln > 1 ? [ddx / Ln, ddy / Ln] : [1, 0];
    const n = [-u[1], u[0]];
    const o = m.o === undefined ? 28 : +m.o;
    const vx = m.ox === undefined ? n[0] * o : +m.ox;
    const vy = m.oy === undefined ? n[1] * o : +m.oy;
    const vl = Math.hypot(vx, vy) || 1;
    const info = measInfo(st, m, N);
    const a = [A[0] + vx, A[1] + vy], b = [B[0] + vx, B[1] + vy];
    const tk = (p: number[]) => <line x1={p[0] - u[0] * 5 - n[0] * 5} y1={p[1] - u[1] * 5 - n[1] * 5} x2={p[0] + u[0] * 5 + n[0] * 5} y2={p[1] + u[1] * 5 + n[1] * 5} />;
    const arr = (p: number[], dir: number) => {
      const tipX = p[0], tipY = p[1];
      const baseX = tipX - u[0] * dir * 8.5, baseY = tipY - u[1] * dir * 8.5;
      return (
        <polygon
          points={`${tipX},${tipY} ${baseX + n[0] * 3.4},${baseY + n[1] * 3.4} ${baseX - n[0] * 3.4},${baseY - n[1] * 3.4}`}
          fill={GC}
          stroke="none"
        />
      );
    };
    const isArrow = m.end === "arrow";
    const ex = (p: number[], q: number[]) => <line x1={p[0]} y1={p[1]} x2={q[0] + (vx / vl) * 4} y2={q[1] + (vy / vl) * 4} strokeDasharray="3 3" />;
    const MI = exportMode ? {} : { "data-mi": mi, "data-vx": vx, "data-vy": vy, style: { cursor: "move" } };
    const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    measEls.push(
      <g key={"me" + mi}>
        <g stroke={GC} strokeWidth={1.3} fill="none">
          {ex(A, a)}
          {ex(B, b)}
          <line
            x1={isArrow ? a[0] + u[0] * 6 : a[0]}
            y1={isArrow ? a[1] + u[1] * 6 : a[1]}
            x2={isArrow ? b[0] - u[0] * 6 : b[0]}
            y2={isArrow ? b[1] - u[1] * 6 : b[1]}
            strokeWidth={1.7}
          />
          {isArrow ? (
            <>
              {arr(a, -1)}
              {arr(b, 1)}
            </>
          ) : (
            <>
              {tk(a)}
              {tk(b)}
            </>
          )}
        </g>
        {!exportMode && mi === msel && <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={GC} strokeOpacity={0.28} strokeWidth={11} strokeLinecap="round" />}
        {!exportMode && <line {...MI} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="transparent" strokeWidth={14} />}
        {halo(cx, cy + 4, GC, fmt(info.d) + " m", 11, 700, "middle", MI)}
        {info.p !== null && Math.abs(info.p - info.d) > 0.0005
          ? halo(cx, cy + 17, GC, "(" + fmt(info.p) + " m along pipe)", 10, 600)
          : info.multi
            ? halo(cx, cy + 17, GC, info.c, 10, 600)
            : null}
      </g>,
    );
  });

  const annEls: ReactNode[] = st.ann.map((a, ai) => {
    const x = ox + a.x * sc, y = oy + a.y * sc, c = a.c || ANN_DEFAULT;
    const isSel = !exportMode && ai === asel;
    const ff = ANN_FONTS[a.ff || "sans"]?.stack || ANN_FONTS.sans.stack;
    const fw = a.fw === "normal" ? 400 : 700;
    const AD = exportMode ? {} : { "data-an": ai, style: { cursor: "move" } };
    if (a.k === "text") {
      const fs = a.fs || 13;
      const lines = (a.t || "").split("\n");
      const lh = fs * 1.28;
      const maxChars = Math.max(1, ...lines.map((ln) => ln.length));
      const boxW = maxChars * fs * 0.62 + 12;
      const boxH = lines.length * lh + 6;
      const topY = y - fs * 0.88 - 3;
      return (
        <g key={"a" + ai} {...AD}>
          {a.bg && (
            <rect x={x - boxW / 2} y={topY} width={boxW} height={boxH} rx={2.5} fill={a.bg} />
          )}
          {isSel && (
            <rect x={x - boxW / 2 - 3} y={topY - 3} width={boxW + 6} height={boxH + 6} rx={4} fill="none" stroke={pal.sel} strokeWidth={1.6} strokeDasharray="3 2" />
          )}
          <text
            x={x}
            y={y}
            textAnchor="middle"
            fontSize={fs}
            fontWeight={fw}
            fontFamily={ff}
            fill={c}
            stroke={a.bg ? "none" : pal.paper}
            strokeWidth={a.bg ? 0 : 4}
            paintOrder="stroke"
          >
            {lines.map((ln, li) => (
              <tspan key={li} x={x} dy={li === 0 ? 0 : lh}>{ln || " "}</tspan>
            ))}
          </text>
        </g>
      );
    }
    const g = ((a.a || 0) * Math.PI) / 180, co = Math.cos(g), si = Math.sin(g), l = a.l || 70;
    const sw = a.sw || 2;
    const headLen = 8 + sw * 2.4;
    const tx = x - co * l, ty = y - si * l;
    const h = [-0.45, 0.45].map((d) => [x - headLen * Math.cos(g + d), y - headLen * Math.sin(g + d)]);
    const lfs = a.fs || 12;
    return (
      <g key={"a" + ai} {...AD}>
        {isSel && <line x1={tx} y1={ty} x2={x} y2={y} stroke={pal.sel} strokeOpacity={0.35} strokeWidth={sw + 9} strokeLinecap="round" />}
        <g stroke={c} strokeWidth={sw} fill={c} strokeLinecap="round">
          <line x1={tx} y1={ty} x2={x - co * (headLen * 0.65)} y2={y - si * (headLen * 0.65)} />
          <polygon points={`${x},${y} ${h[0][0]},${h[0][1]} ${h[1][0]},${h[1][1]}`} stroke="none" />
        </g>
        {!exportMode && <line x1={tx} y1={ty} x2={x} y2={y} stroke="transparent" strokeWidth={Math.max(14, sw + 10)} />}
        {a.t && (
          <text
            x={tx - co * 6}
            y={ty - si * 6 + (si > 0.5 ? -2 : si < -0.5 ? lfs : 4)}
            textAnchor={co > 0.3 ? "end" : co < -0.3 ? "start" : "middle"}
            fontSize={lfs}
            fontWeight={fw}
            fontFamily={ff}
            fill={c}
            stroke={pal.paper}
            strokeWidth={4}
            paintOrder="stroke"
          >
            {a.t}
          </text>
        )}
      </g>
    );
  });

  const AP = activePoint(st);
  const nodeHits: ReactNode[] = [];
  if (!exportMode) {
    if (tool === "meas" && pend !== null && pend < N.length) {
      const q = P(pend);
      nodeHits.push(<circle key="pend" cx={q[0]} cy={q[1]} r={12} fill="none" stroke={MEAS_DEFAULT} strokeWidth={2} strokeDasharray="3 2" />);
    }
    for (let i = 0; i <= st.segs.length; i++) {
      const q = P(i);
      const on = showSel && tool !== "meas" && i === AP;
      nodeHits.push(
        <circle key={"n" + i} data-n={i} cx={q[0]} cy={q[1]} r={on ? 10 : 9} fill={on ? pal.sel : "transparent"} fillOpacity={on ? 0.3 : 1} stroke={on ? pal.sel : "none"} strokeWidth={2} className={tool === "meas" ? "iso-node-meas" : "iso-node"} style={{ cursor: "pointer" }} />,
      );
    }
  }

  // Compass triad (E / N / Up) with directional arrowheads
  const cxp = W - 64, cyp = H - 48, cl = 26;
  const axes: [string, number, number][] = [
    ["E", ISO_C, -ISO_S],
    ["N", -ISO_C, -ISO_S],
    ["Up", 0, -1],
  ];
  const compassLabels: [string, number, number][] = mode === "plan"
    ? [["E", 1, 0], ["N", 0, -1], ["UP", 0, -1]]
    : mode === "front"
      ? [["E", 1, 0], ["UP", 0, -1], ["N", -ISO_C, -ISO_S]]
      : mode === "side"
        ? [["N", 1, 0], ["UP", 0, -1], ["E", -ISO_C, -ISO_S]]
        : axes;
  const compass = (
    <g transform={`translate(${cxp},${cyp})`} fontSize={9} fontWeight={700} fill={pal.mute}>
      <circle r={2.6} fill={pal.ink} />
      {compassLabels.map(([nm, ux, uy]) => {
        const ang = Math.atan2(uy, ux);
        const ex = ux * cl, ey = uy * cl;
        const ah = [-0.48, 0.48].map((d) => [ex - 6.5 * Math.cos(ang + d), ey - 6.5 * Math.sin(ang + d)]);
        return (
          <g key={nm}>
            <line x1={0} y1={0} x2={ex - ux * 4} y2={ey - uy * 4} stroke={pal.ink} strokeWidth={1.3} />
            <polygon points={`${ex},${ey} ${ah[0][0]},${ah[0][1]} ${ah[1][0]},${ah[1][1]}`} fill={pal.ink} />
            <text x={ux * (cl + 11)} y={uy * (cl + 11) + 3} textAnchor="middle" fill={pal.ink}>{nm}</text>
          </g>
        );
      })}
    </g>
  );

  const tb = st.tb;
  const hasTb = !!(tb.no || tb.rev || tb.by || tb.date);

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`${vz.x} ${vz.y} ${W / vz.z} ${FH / vz.z}`} fontFamily={fontFamily} role="img" aria-label={`${mode === "live" ? "3D live" : mode === "iso" ? "2D isometric" : mode} pipe drawing`} className={exportMode ? undefined : "iso-svg"} data-testid="svg-drawing">
      {exportMode && <rect width={W} height={FH} fill="#ffffff" />}
      <defs>
        <clipPath id="iso-cp">
          <rect x={-W} y={-H} width={3 * W} height={3 * H} />
        </clipPath>
      </defs>
      <g clipPath="url(#iso-cp)">
        <path d={gd} stroke={pal.grid} strokeWidth={0.7} fill="none" />
      </g>
      <text x={W / 2} y={28} textAnchor="middle" fontSize={18} fontWeight={700} fill={pal.ink}>{st.title || ""}</text>
      {segEls}
      {!st.segs.length && (
        <text x={W / 2} y={H / 2 + 50} textAnchor="middle" fontSize={15} fill={pal.mute}>
          Type a move such as “up 5, right 10” in Quick entry to start
        </text>
      )}
      {labels}
      <rect x={s0[0] - 5} y={s0[1] - 5} width={10} height={10} fill={pal.dim} />
      {showPn && <text x={s0[0] + 9} y={s0[1] + 16} fontSize={10} fill={pal.mute}>0</text>}
      {markers}
      {fittingEls}
      <g fontSize={11} fill={pal.ink} transform={`translate(14,${H - 104})`}>
        <rect width={10} height={10} fill={pal.anchor} />
        <text x={16} y={9}>Anchor</text>
        <rect x={2} y={16} width={6} height={14} fill={pal.slider} />
        <text x={16} y={27}>Slider shoe</text>
        <rect y={36} width={10} height={10} fill={pal.dim} />
        <text x={16} y={45}>Connection</text>
        <rect x={2} y={52} width={6} height={14} fill={pal.ink} />
        <text x={16} y={63}>End flange</text>
        <circle cx={5.5} cy={79} r={6.5} fill={pal.dim} stroke={pal.ink} strokeWidth={0.9} />
        <text x={18} y={83}>Steam supply flow meter</text>
      </g>
      {compass}
      {measEls}
      {annEls}
      {nodeHits}
      {hasTb && (
        <g>
          <line x1={0} y1={H} x2={W} y2={H} stroke={pal.line} />
          {([["Drawing no.", tb.no], ["Revision", tb.rev], ["Drawn by", tb.by], ["Date", tb.date]] as [string, string][]).map((r, i) => {
            const y = H + 22 + i * 22;
            return (
              <g key={r[0]}>
                <line x1={620} y1={y - 15} x2={884} y2={y - 15} stroke={pal.line} />
                <text x={620} y={y} fontSize={11} fill={pal.mute}>{r[0]}</text>
                <text x={710} y={y} fontSize={12} fontWeight={600} fill={pal.ink}>{r[1] || ""}</text>
              </g>
            );
          })}
        </g>
      )}
      {st.tabs.map((b, i) => {
        const { rr, cols, cw, rh, w, h } = tableSize(st, b);
        return (
          <g key={"t" + i} data-tab={exportMode ? undefined : i} transform={`translate(${b.x},${b.y})`} style={exportMode ? undefined : { cursor: "move", touchAction: "none" }}>
            <rect width={w} height={h} fill={pal.paper} stroke={pal.ink} />
            <rect width={w} height={rh} fill={pal.bg} stroke={pal.ink} />
            <text x={6} y={13} fontSize={11} fontWeight={700} fill={pal.ink}>{b.t || ""}</text>
            {rr.map((r, ri) => {
              const y = (ri + 1) * rh;
              return (
                <g key={ri}>
                  <line x1={0} y1={y} x2={w} y2={y} stroke={pal.ink} strokeWidth={0.6} />
                  {r.map((c, ci) => (
                    <text key={ci} x={ci * cw + 6} y={y + 13} fontSize={10.5} fill={pal.ink}>{String(c)}</text>
                  ))}
                </g>
              );
            })}
            {Array.from({ length: cols - 1 }, (_, k) => (
              <line key={"c" + k} x1={(k + 1) * cw} y1={rh} x2={(k + 1) * cw} y2={h} stroke={pal.ink} strokeWidth={0.6} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
