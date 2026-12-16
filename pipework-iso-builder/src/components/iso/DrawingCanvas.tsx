import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bold, CornerDownLeft, Crosshair, Hash, Highlighter, Maximize, Redo2, RotateCcw, Ruler, Tag, Trash2, Type, Undo2, ZoomIn, ZoomOut, EyeOff, AlertCircle } from "lucide-react";
import type { IsoStore } from "@/hooks/use-iso-store";
import type { AnnFont, ViewMode } from "@/lib/iso-types";
import { ANN_FONTS, ANN_FONT_KEYS, SUP, activePoint, computeLayout, deleteSeg, deleteSegs, gridStep, parseCommand, ptOf, snapMeasOffset, tableSize } from "@/lib/iso-engine";
import { cn } from "@/lib/utils";
import { IconBtn, NumField } from "./fields";
import { APP_PAL, ANN_DEFAULT, IsoDrawing, MEAS_DEFAULT } from "./IsoDrawing";

type Drag =
  | { k: "tab"; i: number; dx: number; dy: number; moved: boolean }
  | { k: "meas"; i: number; px: number; py: number; vx: number; vy: number; moved: boolean }
  | { k: "lb"; i: number; px: number; py: number; vx: number; vy: number; moved: boolean }
  | { k: "ann"; i: number; px: number; py: number; ax: number; ay: number; moved: boolean }
  | { k: "orbit"; x: number; y: number; yaw: number; pitch: number; moved: boolean }
  | { k: "pan"; x: number; y: number; vx: number; vy: number; moved: boolean };

const isTyping = (t: EventTarget | null) => {
  const g = (t as HTMLElement | null)?.tagName;
  return g === "INPUT" || g === "SELECT" || g === "TEXTAREA";
};

export function CommandBar({ store }: { store: IsoStore }) {
  const { st } = store;
  const [q, setQ] = useState("");
  const [defSup, setDefSup] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const submit = () => {
    const r = parseCommand(st, q, defSup);
    if (r.error) {
      setErr(r.error);
      setShake((s) => s + 1);
      inputRef.current?.focus();
      return;
    }
    if (r.fitting) st.fittings = [...(st.fittings || []), r.fitting];
    st.segs.push(...r.segs);
    if (r.segs.length) st.sel = st.segs.length - 1;
    setQ("");
    setErr(null);
    store.all();
  };
  const ap = activePoint(st);
  return (
    <div className="rounded-lg border border-border bg-card shadow-[0_1px_0_hsl(var(--foreground)/0.04)]">
      <div className="flex items-center gap-2 px-2.5 py-2">
        <span className="flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-[color-mix(in_srgb,var(--iso-sel)_16%,transparent)] px-2 font-mono text-[11.5px] font-semibold text-[color:var(--iso-sel)]" title="Active start point. Click any point on the drawing to change it." data-testid="text-active-point">
          <Crosshair className="h-3.5 w-3.5" /> PT {ap}
        </span>
        <span className="font-mono text-[13px] font-semibold text-primary">&gt;</span>
        <input
          key={shake}
          ref={inputRef}
          value={q}
          onChange={(e) => { setQ(e.target.value); if (err) setErr(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
          placeholder='up 23, left 1, back 2.5 x4 · add pump'
          autoComplete="off"
          spellCheck={false}
          className={cn("h-8 min-w-0 flex-1 bg-transparent font-mono text-[13.5px] outline-none placeholder:text-muted-foreground/60", err && "iso-shake text-destructive")}
          data-testid="input-command"
        />
        <select
          className="field tight !w-auto max-w-[148px] text-[12px]"
          title="Default end point applied to new segments"
          value={defSup}
          onChange={(e) => setDefSup(e.target.value)}
          data-testid="select-default-support"
        >
          {SUP.map((z) => <option key={z} value={z}>{z ? `End: ${z}` : "End: None"}</option>)}
        </select>
        <button type="button" onClick={submit} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 text-[12.5px] font-semibold text-primary-foreground transition-transform active:scale-[0.97]" data-testid="button-add-command">
          Add <CornerDownLeft className="h-3.5 w-3.5" />
        </button>
      </div>
      {err ? (
        <div className="iso-in flex items-start gap-2 border-t border-destructive/30 bg-destructive/[0.07] px-3 py-1.5 text-[12px] text-destructive" role="alert" data-testid="text-command-error">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {err}
        </div>
      ) : (
        <div className="border-t border-border px-3 py-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
          <span className="font-mono text-foreground/85">up ↑ · down ↓ · left ↙ · right ↗ · back ↖ · forward ↘</span> (u d l r b f fwd) + metres ·{" "}
          <span className="font-mono text-foreground/85">@80</span> sets DN · <span className="font-mono text-foreground/85">A10 / B5 / C0</span> sets support ·{" "}
          <span className="font-mono text-foreground/85">;</span> branches from PT {ap} · <span className="font-mono text-foreground/85">back 2.5 x4</span> repeats
        </div>
      )}
    </div>
  );
}

export function DrawingCanvas({ store, onAnnotationOpen }: { store: IsoStore; onAnnotationOpen?: () => void }) {
  const { st, ui } = store;
  const mode = ui.view.mode || "iso";
  const L = computeLayout(st, mode, ui.view);
  const svgRef = useRef<SVGSVGElement>(null);
  const storeRef = useRef(store);
  storeRef.current = store;
  const layoutRef = useRef(L);
  layoutRef.current = L;
  const drag = useRef<Drag | null>(null);
  const flags = useRef({ suppressClick: false, armed: false });

  const toSvg = (cx: number, cy: number): [number, number] => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return [0, 0];
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return [p.x, p.y];
  };

  const zoomAt = (cx: number, cy: number, f: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const { ui: u, bump } = storeRef.current;
    const { W, FH } = layoutRef.current;
    const r = svg.getBoundingClientRect();
    const fx = (cx - r.left) / r.width, fy = (cy - r.top) / r.height;
    const v = u.view;
    const px = v.x + (fx * W) / v.z, py = v.y + (fy * FH) / v.z;
    const z = Math.min(12, Math.max(0.3, v.z * f));
    u.view = { z, x: px - (fx * W) / z, y: py - (fy * FH) / z };
    bump();
  };
  const zoomMid = (f: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (r) zoomAt(r.left + r.width / 2, r.top + r.height / 2, f);
  };

  // Wheel (non-passive), window drag + key handling
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });

    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const { st: s, ui: u, bump } = storeRef.current;
      const Ly = layoutRef.current;
      if (d.k === "orbit") {
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 3) return;
        d.moved = true;
        u.view = {
          ...u.view,
          yaw: d.yaw + (dx / Math.max(svg.clientWidth, 1)) * Math.PI * 2,
          pitch: Math.max(-1.45, Math.min(1.45, d.pitch + (dy / Math.max(svg.clientHeight, 1)) * Math.PI)),
        };
        bump();
        return;
      }
      if (d.k === "pan") {
        const r = svg.getBoundingClientRect();
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 4) return;
        d.moved = true;
        u.view = { ...u.view, x: d.vx - ((dx / r.width) * Ly.W) / u.view.z, y: d.vy - ((dy / r.height) * Ly.FH) / u.view.z };
        bump();
        return;
      }
      const p = toSvg(e.clientX, e.clientY);
      if (d.k === "tab") {
        const b = s.tabs[d.i];
        if (!b) return;
        const { w, h } = tableSize(s, b);
        const nx = Math.round(Math.min(Math.max(p[0] - d.dx, 0), Math.max(0, Ly.W - w)));
        const ny = Math.round(Math.min(Math.max(p[1] - d.dy, 0), Math.max(0, Ly.FH - h)));
        if (nx !== b.x || ny !== b.y) { b.x = nx; b.y = ny; d.moved = true; bump(); }
      } else if (d.k === "meas") {
        const m = s.meas[d.i];
        if (!m) return;
        const rawX = d.vx + p[0] - d.px;
        const rawY = d.vy + p[1] - d.py;
        let x: number, y: number;
        if (e.altKey) {
          x = Math.round(rawX);
          y = Math.round(rawY);
        } else {
          const A = ptOf(Ly, m.a);
          const B = ptOf(Ly, m.b);
          [x, y] = snapMeasOffset(A, B, rawX, rawY, Ly.sc);
        }
        if (x !== m.ox || y !== m.oy) { m.ox = x; m.oy = y; d.moved = true; bump(); }
      } else if (d.k === "lb") {
        const sg = s.segs[d.i];
        if (!sg) return;
        const x = Math.round(d.vx + p[0] - d.px), y = Math.round(d.vy + p[1] - d.py);
        if (!d.moved && Math.hypot(x - d.vx, y - d.vy) < 3) return;
        d.moved = true;
        sg.lx = x; sg.ly = y;
        bump();
      } else if (d.k === "ann") {
        const a = s.ann[d.i];
        if (!a) return;
        const dx = p[0] - d.px, dy = p[1] - d.py;
        if (!d.moved && Math.hypot(dx, dy) < 3) return;
        d.moved = true;
        a.x = d.ax + dx / Ly.sc; a.y = d.ay + dy / Ly.sc;
        bump();
      }
    };
    const onUp = () => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      if (d.moved) {
        flags.current.suppressClick = true;
        if (d.k !== "pan" && d.k !== "orbit") storeRef.current.save(true);
      }
    };
    const onClickWin = (e: MouseEvent) => {
      const t = e.target as Element | null;
      flags.current.armed = !!(t && t.closest && t.closest("[data-i]"));
    };
    const onKey = (e: KeyboardEvent) => {
      const { st: s, ui: u, bump, undo, redo, all, setTool } = storeRef.current;
      if (e.key === "Escape") {
        const a = document.activeElement as HTMLElement | null;
        if (a && isTyping(a)) a.blur();
        if (u.tool) setTool(null);
        u.pend = null; u.msel = null; u.asel = null; u.multi = []; u.desel = true; s.pt = undefined;
        bump();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (isTyping(e.target)) return;
        if (u.msel !== null) { e.preventDefault(); s.meas.splice(u.msel, 1); u.msel = null; all(); return; }
        if (u.asel !== null) { e.preventDefault(); s.ann.splice(u.asel, 1); u.asel = null; all(); return; }
        if (u.multi.length > 0 && s.segs.length) {
          e.preventDefault();
          flags.current.armed = false;
          deleteSegs(s, u.multi);
          u.multi = [];
          all();
          return;
        }
        if (!flags.current.armed || !s.segs.length) return;
        e.preventDefault();
        flags.current.armed = false;
        deleteSeg(s);
        all();
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k !== "z" && k !== "y") return;
      const g = e.target as HTMLInputElement | null;
      if (g && g.tagName === "INPUT" && (g.type === "text" || !g.type) && g.value) return;
      e.preventDefault();
      if (k === "y" || e.shiftKey) redo(); else undo();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("click", onClickWin, true);
    window.addEventListener("keydown", onKey);
    return () => {
      svg.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("click", onClickWin, true);
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dataOf = (t: Element | null, attr: string): string | undefined => {
    const el = t?.closest?.(`[data-${attr}]`) as HTMLElement | SVGElement | null;
    return el ? (el as SVGElement).dataset[attr] : undefined;
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    flags.current.suppressClick = false;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const t = e.target as Element;
    const p = toSvg(e.clientX, e.clientY);
    const tab = dataOf(t, "tab");
    if (tab !== undefined) {
      const b = st.tabs[+tab];
      drag.current = { k: "tab", i: +tab, dx: p[0] - b.x, dy: p[1] - b.y, moved: false };
      e.preventDefault();
      return;
    }
    const ds = (t as SVGElement).dataset || {};
    if (!ui.tool && ds.mi !== undefined) {
      ui.msel = +ds.mi;
      ui.asel = null;
      drag.current = { k: "meas", i: +ds.mi, px: p[0], py: p[1], vx: +(ds.vx || 0), vy: +(ds.vy || 0), moved: false };
      flags.current.suppressClick = true;
      store.bump();
      e.preventDefault();
      return;
    }
    if (!ui.tool && ds.lb !== undefined) {
      const sg = st.segs[+ds.lb];
      drag.current = { k: "lb", i: +ds.lb, px: p[0], py: p[1], vx: sg.lx || 0, vy: sg.ly || 0, moved: false };
      return;
    }
    const an = dataOf(t, "an");
    if (!ui.tool && an !== undefined) {
      const a = st.ann[+an];
      ui.asel = +an;
      ui.msel = null;
      drag.current = { k: "ann", i: +an, px: p[0], py: p[1], ax: a.x, ay: a.y, moved: false };
      flags.current.suppressClick = true;
      store.bump();
      e.preventDefault();
      return;
    }
    if (ds.n !== undefined || ds.i !== undefined) return;
    if (mode === "live" && !ui.tool && !e.shiftKey) {
      drag.current = { k: "orbit", x: e.clientX, y: e.clientY, yaw: ui.view.yaw ?? -Math.PI / 4, pitch: ui.view.pitch ?? Math.PI / 6, moved: false };
    } else {
      drag.current = { k: "pan", x: e.clientX, y: e.clientY, vx: ui.view.x, vy: ui.view.y, moved: false };
    }
  };

  const onClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (flags.current.suppressClick) { flags.current.suppressClick = false; return; }
    const t = e.target as SVGElement;
    const ds = t.dataset || {};
    if (ds.hl !== undefined && !ui.tool) { st.segs[+ds.hl].hl = true; store.all(); return; }
    if (!ui.tool && ui.msel !== null && ds.mi === undefined) { ui.msel = null; store.bump(); }
    if (!ui.tool && ui.asel !== null && dataOf(t, "an") === undefined) { ui.asel = null; store.bump(); }
    if (ui.tool === "meas") {
      // Measure mode: only picks endpoints. Never changes active point or selected segment.
      if (ds.n === undefined) return;
      const n = +ds.n;
      if (ui.pend === null) { ui.pend = n; store.bump(); }
      else if (n !== ui.pend) {
        const A = ptOf(L, ui.pend);
        const B = ptOf(L, n);
        const step = gridStep(L.sc);
        const [ox, oy] = snapMeasOffset(A, B, 0, step >= 22 ? step : step * 2, L.sc);
        st.meas.push({ a: ui.pend, b: n, ox, oy, end: "tick" });
        ui.msel = st.meas.length - 1;
        store.setTool(null);
        store.save(true);
      }
      return;
    }
    if (ui.tool === "arrow" || ui.tool === "text") {
      const p = toSvg(e.clientX, e.clientY);
      const k = ui.tool;
      st.ann.push({
        k,
        x: (p[0] - L.ox) / L.sc,
        y: (p[1] - L.oy) / L.sc,
        a: 45,
        l: 70,
        c: k === "text" ? "#1d1d1b" : ANN_DEFAULT,
        t: k === "text" ? "Label" : "",
        fs: k === "text" ? 13 : 12,
        ff: "sans",
        fw: "bold",
        sw: 2,
      });
      const idx = st.ann.length - 1;
      ui.asel = idx;
      ui.msel = null;
      store.setTool(null);
      store.all();
      onAnnotationOpen?.();
      setTimeout(() => {
        const f = document.getElementById(`ann-text-${idx}`) as HTMLInputElement | HTMLTextAreaElement | null;
        if (f) { f.focus(); f.select(); }
      }, 40);
      return;
    }
    if (ds.n !== undefined) {
      const n = +ds.n;
      st.pt = n;
      ui.desel = false;
      ui.multi = [];
      if (n > 0) st.sel = n - 1;
      store.save();
      return;
    }
    if (ds.i !== undefined) {
      const idx = +ds.i;
      if (e.shiftKey) {
        const set = new Set(ui.multi.length ? ui.multi : !ui.desel && st.segs[st.sel] ? [st.sel] : []);
        if (set.has(idx) && set.size > 1) set.delete(idx);
        else set.add(idx);
        ui.multi = [...set].sort((a, b) => a - b);
        ui.desel = false;
        st.sel = idx;
        store.bump();
      } else {
        ui.multi = [];
        st.sel = idx;
        store.all();
      }
    }
  };

  const msg =
    ui.tool === "meas"
      ? ui.pend === null ? "Measure: click the first point. Esc cancels." : `Measure from PT ${ui.pend}: click the second point.`
      : ui.tool === "arrow" ? "Click the drawing where the arrow should point. Esc cancels."
      : ui.tool === "text" ? "Click the drawing to place the text. Esc cancels."
      : mode === "live"
        ? "Drag to orbit · Shift-drag to pan · scroll to zoom."
        : "Scroll to zoom · drag background to pan · drag tables, labels, arrows, text and measurements.";

  const m = ui.msel !== null ? st.meas[ui.msel] : null;
  const ann = ui.asel !== null ? st.ann[ui.asel] : null;
  const setViewMode = (next: ViewMode) => {
    ui.view = { z: 1, x: 0, y: 0, mode: next, ...(next === "live" ? { yaw: -Math.PI / 4, pitch: Math.PI / 6 } : {}) };
    store.bump();
  };
  const viewModes: [ViewMode, string][] = [
    ["iso", "2D ISO"],
    ["live", "3D live"],
    ["plan", "plan"],
    ["front", "front"],
    ["side", "side"],
  ];

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-1.5">
        <IconBtn title="Undo (Ctrl+Z)" disabled={!store.canUndo} onClick={store.undo} testId="button-undo"><Undo2 className="h-4 w-4" /></IconBtn>
        <IconBtn title="Redo (Ctrl+Y)" disabled={!store.canRedo} onClick={store.redo} testId="button-redo"><Redo2 className="h-4 w-4" /></IconBtn>
        <span className="mx-1 h-5 w-px bg-border" />
        <IconBtn title="Zoom out" onClick={() => zoomMid(0.8)} testId="button-zoom-out"><ZoomOut className="h-4 w-4" /></IconBtn>
        <span className="w-12 text-center font-mono text-[11.5px] text-muted-foreground" data-testid="text-zoom">{Math.round(ui.view.z * 100)}%</span>
        <IconBtn title="Zoom in" onClick={() => zoomMid(1.25)} testId="button-zoom-in"><ZoomIn className="h-4 w-4" /></IconBtn>
        <IconBtn title="Fit drawing" onClick={() => { ui.view = { ...ui.view, z: 1, x: 0, y: 0, mode }; store.bump(); }} testId="button-zoom-fit"><Maximize className="h-4 w-4" /> Fit</IconBtn>
        <span className="mx-1 h-5 w-px bg-border" />
        <div className="flex overflow-hidden rounded-md border border-border" role="group" aria-label="Drawing view">
          {viewModes.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setViewMode(value)}
              className={cn(
                "h-7 px-2 text-[11px] font-semibold capitalize transition-colors",
                mode === value ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
              data-testid={`button-view-${value}`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="mx-1 h-5 w-px bg-border" />
        <IconBtn title="Measure" active={ui.tool === "meas"} onClick={() => store.setTool("meas")} testId="button-measure"><Ruler className="h-4 w-4" /> Measure</IconBtn>
        <IconBtn title="Arrow" active={ui.tool === "arrow"} onClick={() => store.setTool("arrow")} testId="button-arrow"><ArrowUpRight className="h-4 w-4" /> Arrow</IconBtn>
        <IconBtn title="Text" active={ui.tool === "text"} onClick={() => store.setTool("text")} testId="button-text"><Type className="h-4 w-4" /> Text</IconBtn>
        <div className="flex flex-wrap items-center gap-1 sm:ml-auto">
          <IconBtn title="Show individual segment lengths" active={!!st.pl} onClick={() => { st.pl = !st.pl; store.save(true); }} testId="toggle-pipe-lengths"><Tag className="h-4 w-4" /> Lengths</IconBtn>
          <IconBtn title="Point numbers" active={!!st.pn} onClick={() => { st.pn = !st.pn; store.save(true); }} testId="toggle-point-numbers"><Hash className="h-4 w-4" /> Points</IconBtn>
          <IconBtn title="Unhide and reset the position of segment length labels" onClick={() => { st.segs.forEach((s) => { delete s.hl; delete s.lx; delete s.ly; }); store.all(); }} testId="button-reset-labels"><RotateCcw className="h-4 w-4" /></IconBtn>
        </div>
      </div>

      <div className={cn("relative bg-[color:var(--iso-paper)]", ui.tool && "cursor-crosshair")} style={{ aspectRatio: `${L.W} / ${L.FH}` }}>
        <IsoDrawing st={st} L={L} pal={APP_PAL} tool={ui.tool} pend={ui.pend} msel={ui.msel} asel={ui.asel} multi={ui.multi} desel={ui.desel} view={ui.view} fontFamily="'IBM Plex Sans', system-ui, sans-serif" svgRef={svgRef} />
      </div>
      <SvgHandlers svgRef={svgRef} onPointerDown={onPointerDown} onClick={onClick} />

      <div className="flex min-h-9 flex-wrap items-center gap-2 border-t border-border px-3 py-1.5 text-[11.5px]">
        {m ? (
          <div className="iso-in flex flex-wrap items-center gap-2" data-testid="panel-selected-measure">
            <span className="font-semibold">Selected measurement</span>
            <span className="font-mono text-muted-foreground">PT {m.a} to PT {m.b}</span>
            <input type="color" className="h-6 w-7 cursor-pointer rounded border border-border bg-transparent p-0" title="Measurement colour" value={m.c || MEAS_DEFAULT} onChange={(e) => { m.c = e.target.value; store.save(); }} data-testid="input-selected-measure-color" />
            <select
              className="field tight !w-auto text-[11.5px]"
              title="Dimension end style"
              value={m.end || "tick"}
              onChange={(e) => { m.end = e.target.value as "tick" | "arrow"; store.save(true); }}
              data-testid="select-selected-measure-end"
            >
              <option value="tick">Tick ends</option>
              <option value="arrow">Arrow ends</option>
            </select>
            <IconBtn className="h-6 px-1.5 text-[11px]" onClick={() => { m.h = true; ui.msel = null; store.all(); }} testId="button-selected-measure-hide"><EyeOff className="h-3 w-3" /> Hide</IconBtn>
            <IconBtn className="h-6 px-1.5 text-[11px]" danger onClick={() => { st.meas.splice(ui.msel!, 1); ui.msel = null; store.all(); }} testId="button-selected-measure-delete"><Trash2 className="h-3 w-3" /> Delete</IconBtn>
            <span className="text-muted-foreground">Drag to snap to grid (hold Alt for free drag).</span>
          </div>
        ) : ann ? (
          <div className="iso-in flex flex-wrap items-center gap-1.5" data-testid="panel-selected-annotation">
            <span className="font-semibold">{ann.k === "arrow" ? "Selected arrow" : "Selected text"}</span>
            <input type="color" className="h-6 w-7 cursor-pointer rounded border border-border bg-transparent p-0" title="Colour" value={ann.c || ANN_DEFAULT} onChange={(e) => { ann.c = e.target.value; store.save(); }} />
            <select className="field tight !w-auto" title="Font family" value={ann.ff || "sans"} onChange={(e) => { ann.ff = e.target.value as AnnFont; store.save(true); }}>
              {ANN_FONT_KEYS.map((fk) => <option key={fk} value={fk}>{ANN_FONTS[fk].label}</option>)}
            </select>
            <NumField className="w-14" title="Font size (px)" min={7} max={48} value={ann.fs || (ann.k === "text" ? 13 : 12)} onValue={(n) => { ann.fs = Math.min(48, Math.max(7, n || 12)); store.save(); }} />
            <IconBtn className="h-6 px-1.5" title="Toggle bold" active={ann.fw !== "normal"} onClick={() => { ann.fw = ann.fw === "normal" ? "bold" : "normal"; store.save(true); }}><Bold className="h-3 w-3" /></IconBtn>
            {ann.k === "text" && (
              <>
                <IconBtn className="h-6 px-1.5" title="Toggle highlight background" active={!!ann.bg} onClick={() => { ann.bg = ann.bg ? "" : "#fde047"; store.save(true); }}><Highlighter className="h-3 w-3" /></IconBtn>
                {ann.bg && <input type="color" className="h-6 w-7 cursor-pointer rounded border border-border bg-transparent p-0" title="Highlight colour" value={ann.bg} onChange={(e) => { ann.bg = e.target.value; store.save(); }} />}
              </>
            )}
            {ann.k === "arrow" && (
              <>
                <span className="text-muted-foreground">Len</span>
                <NumField className="w-14" title="Arrow length (px)" min={5} value={ann.l} onValue={(n) => { ann.l = Math.max(5, n || 5); store.save(); }} />
                <span className="text-muted-foreground">Angle</span>
                <NumField className="w-14" title="Angle (0 = right, 90 = down)" value={ann.a} onValue={(n) => { ann.a = n || 0; store.save(); }} />
                <span className="text-muted-foreground">Size</span>
                <NumField className="w-12" title="Arrow thickness & head size" min={1} max={10} step={0.5} value={ann.sw || 2} onValue={(n) => { ann.sw = Math.min(10, Math.max(1, n || 2)); store.save(); }} />
              </>
            )}
            <IconBtn className="h-6 px-1.5 text-[11px]" danger onClick={() => { st.ann.splice(ui.asel!, 1); ui.asel = null; store.all(); }} testId="button-selected-annotation-delete"><Trash2 className="h-3 w-3" /> Delete</IconBtn>
          </div>
        ) : (
          <span className={cn("text-muted-foreground", ui.tool && "font-medium text-primary")} data-testid="text-tool-hint">{msg}</span>
        )}
      </div>
    </div>
  );
}

/** Attaches React-style handlers to the drawing's SVG element via native listeners. */
function SvgHandlers({
  svgRef,
  onPointerDown,
  onClick,
}: {
  svgRef: React.RefObject<SVGSVGElement | null>;
  onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => void;
  onClick: (e: React.MouseEvent<SVGSVGElement>) => void;
}) {
  const pd = useRef(onPointerDown);
  const ck = useRef(onClick);
  pd.current = onPointerDown;
  ck.current = onClick;
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const a = (e: PointerEvent) => pd.current(e as unknown as React.PointerEvent<SVGSVGElement>);
    const b = (e: MouseEvent) => ck.current(e as unknown as React.MouseEvent<SVGSVGElement>);
    svg.addEventListener("pointerdown", a);
    svg.addEventListener("click", b);
    return () => {
      svg.removeEventListener("pointerdown", a);
      svg.removeEventListener("click", b);
    };
  }, [svgRef]);
  return null;
}
