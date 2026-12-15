import { useState } from "react";
import { Copy, Eraser, ListPlus, Repeat2, Scissors, Trash2, X } from "lucide-react";
import type { IsoStore } from "@/hooks/use-iso-store";
import { DIRS, DIR_KEYS, SIZES, SUP, deleteSeg, deleteSegs, fmtMm, gapCode, insertAfter, r3, splitSeg } from "@/lib/iso-engine";
import type { DirKey, IsoState } from "@/lib/iso-types";
import { cn } from "@/lib/utils";
import { Hint, IconBtn, NumField, Section } from "./fields";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type SplitMode = "spacing" | "parts" | "at";

function straightRunRange(st: IsoState, i: number): [number, number] {
  const g = st.segs;
  if (!g[i]) return [0, 0];
  const same = (a: number, b: number) => g[a].d === g[b].d && g[a].dn === g[b].dn;
  let s = i;
  while (s > 0 && g[s].f === s && same(s - 1, s)) s--;
  let e = i;
  while (e + 1 < g.length && g[e + 1].f === e + 1 && same(e, e + 1)) e++;
  return [s, e];
}

function computeSplitLengths(total: number, mode: SplitMode, val: number): number[] {
  if (total <= 0) return [];
  if (mode === "spacing") {
    const step = r3(val);
    if (step <= 0 || step >= total) return [];
    const out: number[] = [];
    let rem = total;
    while (rem - step > 0.0005 && out.length < 199) {
      out.push(step);
      rem = r3(rem - step);
    }
    if (rem > 0.0005) out.push(rem);
    return out.length >= 2 ? out : [];
  }
  if (mode === "parts") {
    const k = Math.min(200, Math.max(2, Math.floor(val)));
    const each = r3(total / k);
    if (each <= 0) return [];
    const out = Array(k - 1).fill(each);
    const last = r3(total - each * (k - 1));
    if (last <= 0) return [];
    out.push(last);
    return out;
  }
  const cut = r3(val);
  if (cut <= 0 || cut >= total) return [];
  return [cut, r3(total - cut)];
}

export function SegmentsTable({ store }: { store: IsoStore }) {
  const { st, ui } = store;
  const [confirm, setConfirm] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitMode, setSplitMode] = useState<SplitMode>("spacing");
  const [splitVal, setSplitVal] = useState<number>(3000);
  const [splitSup, setSplitSup] = useState<string>("");
  const [fillOpen, setFillOpen] = useState(false);
  const [fillTarget, setFillTarget] = useState<"selected" | "range">("range");
  const [fillSup, setFillSup] = useState<string>("Slider 5-10mm");
  const [fillFrom, setFillFrom] = useState<number>(1);
  const [fillTo, setFillTo] = useState<number>(1);
  const [fillSkipLast, setFillSkipLast] = useState<boolean>(false);
  const dnOptions = [...new Set([...SIZES, ...st.segs.map((s) => s.dn)])].sort((a, b) => a - b);
  const cur = st.segs[st.sel];
  const activeMulti = ui.multi.filter((i) => i >= 0 && i < st.segs.length);
  const multiSet = activeMulti.length ? new Set(activeMulti) : null;
  const hasMulti = activeMulti.length > 1;
  const preview = cur ? computeSplitLengths(cur.l, splitMode, splitMode === "parts" ? splitVal : splitVal / 1000) : [];
  const runRange = cur ? straightRunRange(st, st.sel) : ([0, 0] as [number, number]);
  const lo = Math.max(1, Math.min(fillFrom, fillTo));
  const hi = Math.min(st.segs.length, Math.max(fillFrom, fillTo));
  const effHi = fillSkipLast && hi > lo ? hi - 1 : hi;
  const fillCount = fillTarget === "selected" && hasMulti ? activeMulti.length : st.segs.length ? Math.max(0, effHi - lo + 1) : 0;
  const fillCode = cur ? gapCode({ ...cur, s: fillSup }) : "";

  const setField = (i: number, f: "f" | "d" | "dn" | "s" | "hl", v: string | boolean) => {
    const s = st.segs[i];
    if (f === "hl") s.hl = !v;
    else if (f === "dn" || f === "f") s[f] = +v;
    else if (f === "d") s.d = v as DirKey;
    else s.s = String(v);
    st.sel = i;
    store.all();
  };

  return (
    <Section
      title={`Segments · ${st.segs.length}`}
      aside={
        <div className="flex gap-1">
          <Popover
            open={fillOpen}
            onOpenChange={(o) => {
              setFillOpen(o);
              if (o && cur) {
                if (hasMulti) {
                  setFillTarget("selected");
                } else {
                  setFillTarget("range");
                  const [rs, re] = straightRunRange(st, st.sel);
                  setFillFrom(rs + 1);
                  setFillTo(re + 1);
                }
                if (cur.s) setFillSup(cur.s);
              }
            }}
          >
            <PopoverTrigger asChild>
              <span>
                <IconBtn title="Repeat support across selected segments, a run, or a range" disabled={!cur} testId="button-fill-support">
                  <Repeat2 className="h-3.5 w-3.5" /> Fill
                </IconBtn>
              </span>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-3 text-[12px]">
              {cur && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Repeat end point</span>
                    {fillCode && <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold">{fillCode}</span>}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-muted-foreground">Set to</label>
                    <select className="field tight w-44" value={fillSup} onChange={(e) => setFillSup(e.target.value)} data-testid="select-fill-support">
                      {SUP.map((z) => <option key={z} value={z}>{z || "None"}</option>)}
                    </select>
                  </div>
                  {hasMulti && (
                    <div className="grid grid-cols-2 gap-1 rounded-md bg-secondary p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setFillTarget("selected")}
                        className={cn("rounded px-1.5 py-1 font-medium transition-colors", fillTarget === "selected" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
                      >
                        Selected ({activeMulti.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFillTarget("range")}
                        className={cn("rounded px-1.5 py-1 font-medium transition-colors", fillTarget === "range" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
                      >
                        Range / Run
                      </button>
                    </div>
                  )}
                  {(!hasMulti || fillTarget === "range") && (
                    <>
                      <div className="grid grid-cols-3 gap-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => { setFillTarget("range"); setFillFrom(runRange[0] + 1); setFillTo(runRange[1] + 1); }}
                          className="rounded border border-border bg-card px-1.5 py-1 font-medium hover:bg-secondary"
                        >
                          This run ({runRange[0] + 1}–{runRange[1] + 1})
                        </button>
                        <button
                          type="button"
                          onClick={() => { setFillTarget("range"); setFillFrom(st.sel + 1); setFillTo(st.segs.length); }}
                          className="rounded border border-border bg-card px-1.5 py-1 font-medium hover:bg-secondary"
                        >
                          To end ({st.sel + 1}–{st.segs.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => { setFillTarget("range"); setFillFrom(1); setFillTo(st.segs.length); }}
                          className="rounded border border-border bg-card px-1.5 py-1 font-medium hover:bg-secondary"
                        >
                          All (1–{st.segs.length})
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Segments</span>
                        <div className="flex items-center gap-1.5">
                          <NumField className="w-16" min={1} max={st.segs.length} value={fillFrom} onValue={(n) => setFillFrom(Math.max(1, Math.min(st.segs.length, Math.round(n) || 1)))} testId="input-fill-from" />
                          <span className="text-muted-foreground">to</span>
                          <NumField className="w-16" min={1} max={st.segs.length} value={fillTo} onValue={(n) => setFillTo(Math.max(1, Math.min(st.segs.length, Math.round(n) || 1)))} testId="input-fill-to" />
                        </div>
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 text-[11.5px] text-muted-foreground">
                        <input type="checkbox" className="h-3.5 w-3.5 accent-[hsl(var(--primary))]" checked={fillSkipLast} onChange={(e) => setFillSkipLast(e.target.checked)} />
                        Keep last point in range unchanged (e.g. corner)
                      </label>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={fillCount < 1}
                    onClick={() => {
                      if (fillTarget === "selected" && hasMulti) {
                        activeMulti.forEach((idx) => { if (st.segs[idx]) st.segs[idx].s = fillSup; });
                      } else {
                        for (let k = lo - 1; k <= effHi - 1; k++) {
                          if (st.segs[k]) st.segs[k].s = fillSup;
                        }
                      }
                      store.all();
                      setFillOpen(false);
                    }}
                    className="w-full rounded-md bg-primary py-1.5 text-[12px] font-semibold text-primary-foreground transition-opacity disabled:opacity-40"
                    data-testid="button-fill-apply"
                  >
                    {fillTarget === "selected" && hasMulti
                      ? `Apply to ${activeMulti.length} selected segments`
                      : `Apply to ${fillCount} segment${fillCount === 1 ? "" : "s"} (#${lo}${effHi > lo ? `–${effHi}` : ""})`}
                  </button>
                </div>
              )}
            </PopoverContent>
          </Popover>
          <Popover
            open={splitOpen}
            onOpenChange={(o) => {
              setSplitOpen(o);
              if (o && cur) {
                if (splitMode === "at") setSplitVal(Math.max(1, Math.round(cur.l * 500)));
                else if (splitMode === "spacing" && splitVal >= cur.l * 1000) setSplitVal(Math.max(1, Math.round(cur.l * 500)));
              }
            }}
          >
            <PopoverTrigger asChild>
              <span>
                <IconBtn title="Split selected segment for supports" disabled={!cur || cur.l <= 0} testId="button-split">
                  <Scissors className="h-3.5 w-3.5" /> Split
                </IconBtn>
              </span>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-3 text-[12px]">
              {cur && (
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="font-semibold">Split segment #{st.sel + 1}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">{fmtMm(cur.l)} mm · {DIRS[cur.d][3]}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-md bg-secondary p-0.5 text-[11px]">
                    {([
                      ["spacing", "Every X mm"],
                      ["parts", "Equal parts"],
                      ["at", "At distance"],
                    ] as [SplitMode, string][]).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setSplitMode(m);
                          if (m === "parts") setSplitVal(2);
                          else if (m === "at") setSplitVal(Math.max(1, Math.round(cur.l * 500)));
                          else setSplitVal(Math.min(3000, Math.max(1, Math.round(cur.l * 500))));
                        }}
                        className={cn("rounded px-1.5 py-1 font-medium transition-colors", splitMode === m ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-muted-foreground">
                      {splitMode === "spacing" ? "Spacing (mm)" : splitMode === "parts" ? "Number of parts" : "Cut at (mm from start)"}
                    </label>
                    <NumField
                      className="w-24"
                      step={1}
                      min={splitMode === "parts" ? 2 : 1}
                      value={splitVal}
                      onValue={(n) => setSplitVal(n)}
                      testId="input-split-value"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-muted-foreground">Support at splits</label>
                    <select className="field tight w-36" value={splitSup} onChange={(e) => setSplitSup(e.target.value)} data-testid="select-split-support">
                      {SUP.map((z) => <option key={z} value={z}>{z || "None"}</option>)}
                    </select>
                  </div>
                  <div className="rounded bg-secondary/70 px-2 py-1.5 font-mono text-[11px] text-muted-foreground">
                    {preview.length >= 2
                      ? `${preview.length} segments: ${preview.slice(0, 6).map((x) => fmtMm(x) + " mm").join(" + ")}${preview.length > 6 ? ` + … (${preview.length - 6} more)` : ""}`
                      : splitMode === "spacing"
                        ? `Enter a spacing smaller than ${fmtMm(cur.l)} mm.`
                        : splitMode === "at"
                          ? `Enter a distance between 0 and ${fmtMm(cur.l)} mm.`
                          : "Enter 2 or more parts."}
                  </div>
                  <button
                    type="button"
                    disabled={preview.length < 2}
                    onClick={() => {
                      splitSeg(st, st.sel, preview, splitSup);
                      store.all();
                      setSplitOpen(false);
                    }}
                    className="w-full rounded-md bg-primary py-1.5 text-[12px] font-semibold text-primary-foreground transition-opacity disabled:opacity-40"
                    data-testid="button-split-apply"
                  >
                    Split into {preview.length >= 2 ? preview.length : 0} segments
                  </button>
                </div>
              )}
            </PopoverContent>
          </Popover>
          <IconBtn title="Insert 1000 mm in line after the selected segment" disabled={!cur} testId="button-insert" onClick={() => { if (!cur) return; insertAfter(st, st.sel, { d: cur.d, l: 1, dn: cur.dn, s: "", f: 0 }); store.all(); }}>
            <ListPlus className="h-3.5 w-3.5" /> 1000 mm
          </IconBtn>
          <IconBtn title="Duplicate selected segment" disabled={!cur} testId="button-duplicate" onClick={() => { if (!cur) return; insertAfter(st, st.sel, { ...cur, s: "" }); store.all(); }}>
            <Copy className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn
            title={hasMulti ? `Delete ${activeMulti.length} selected segments (Del)` : "Delete selected segment (Del)"}
            danger
            disabled={!cur}
            testId="button-delete"
            onClick={() => {
              if (hasMulti) {
                deleteSegs(st, activeMulti);
                ui.multi = [];
              } else {
                deleteSeg(st);
              }
              store.all();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn title="Clear all segments" danger disabled={!st.segs.length} testId="button-clear" onClick={() => setConfirm(true)}>
            <Eraser className="h-3.5 w-3.5" />
          </IconBtn>
        </div>
      }
    >
      {hasMulti && (
        <div className="iso-in mb-2 flex flex-wrap items-center gap-1.5 rounded-md border border-[color:var(--iso-sel)] bg-[color-mix(in_srgb,var(--iso-sel)_12%,transparent)] px-2 py-1.5 text-[11.5px]" data-testid="bar-multi-select">
          <span className="font-mono font-semibold text-[color:var(--iso-sel)]">{activeMulti.length} selected</span>
          <select
            className="field tight !w-auto max-w-[135px] text-[11.5px]"
            defaultValue="__pick"
            title="Set End point on all selected segments"
            onChange={(e) => {
              const v = e.target.value;
              if (v === "__pick") return;
              activeMulti.forEach((idx) => { if (st.segs[idx]) st.segs[idx].s = v; });
              e.target.value = "__pick";
              store.all();
            }}
          >
            <option value="__pick">Set end point…</option>
            {SUP.map((z) => <option key={z} value={z}>{z || "None"}</option>)}
          </select>
          <select
            className="field tight !w-auto text-[11.5px]"
            defaultValue="__pick"
            title="Set DN on all selected segments"
            onChange={(e) => {
              const v = e.target.value;
              if (v === "__pick") return;
              activeMulti.forEach((idx) => { if (st.segs[idx]) st.segs[idx].dn = +v; });
              e.target.value = "__pick";
              store.all();
            }}
          >
            <option value="__pick">Set DN…</option>
            {dnOptions.map((z) => <option key={z} value={z}>DN{z}</option>)}
          </select>
          <IconBtn
            className="ml-auto h-6 px-1.5 text-[11px]"
            danger
            title="Delete selected segments"
            onClick={() => { deleteSegs(st, activeMulti); ui.multi = []; store.all(); }}
          >
            <Trash2 className="h-3 w-3" /> Delete
          </IconBtn>
          <IconBtn
            className="h-6 px-1"
            title="Clear multi-selection"
            onClick={() => { ui.multi = []; store.bump(); }}
          >
            <X className="h-3 w-3" />
          </IconBtn>
        </div>
      )}
      {st.segs.length ? (
        <div className="-mx-1 max-h-[46vh] overflow-auto">
          <table className="w-full border-separate border-spacing-y-0.5 text-[12px]">
            <thead className="sticky top-0 z-10 bg-sidebar">
              <tr className="text-left text-[9.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                <th className="px-1 pb-1.5">#</th>
                <th className="px-1 pb-1.5">From</th>
                <th className="px-1 pb-1.5">Direction</th>
                <th className="px-1 pb-1.5">Length mm</th>
                <th className="px-1 pb-1.5">DN</th>
                <th className="px-1 pb-1.5">End point</th>
                <th className="px-1 pb-1.5" title="Show pipe length label">Lbl</th>
              </tr>
            </thead>
            <tbody>
              {st.segs.map((s, i) => {
                const on = !ui.desel && (multiSet ? multiSet.has(i) : i === st.sel);
                return (
                  <tr key={i} className={cn("group transition-colors", on ? "bg-[color-mix(in_srgb,var(--iso-sel)_16%,transparent)]" : "hover:bg-secondary/60")} data-testid={`row-segment-${i}`}>
                    <td
                      data-i={i}
                      title={`Ends at point ${i + 1} · Shift+click to select range · Ctrl/Cmd+click to toggle`}
                      onClick={(e) => {
                        if (e.shiftKey) {
                          const a = Math.min(st.sel, i);
                          const b = Math.max(st.sel, i);
                          const set = new Set(ui.multi);
                          for (let k = a; k <= b; k++) set.add(k);
                          ui.multi = [...set].sort((x, y) => x - y);
                          ui.desel = false;
                          st.sel = i;
                          store.bump();
                        } else if (e.ctrlKey || e.metaKey) {
                          const set = new Set(ui.multi.length ? ui.multi : !ui.desel ? [st.sel] : []);
                          if (set.has(i) && set.size > 1) set.delete(i);
                          else set.add(i);
                          ui.multi = [...set].sort((x, y) => x - y);
                          ui.desel = false;
                          st.sel = i;
                          store.bump();
                        } else {
                          ui.multi = [];
                          st.sel = i;
                          store.all();
                        }
                      }}
                      className={cn("w-7 cursor-pointer select-none rounded-l-md px-1 text-center font-mono text-[11px]", on ? "font-semibold text-[color:var(--iso-sel)]" : "text-muted-foreground")}
                    >
                      {i + 1}
                    </td>
                    <td className="px-0.5">
                      <select className="field tight tnum-mono w-14" value={Math.min(s.f, i)} onChange={(e) => setField(i, "f", e.target.value)} data-testid={`select-from-${i}`}>
                        {Array.from({ length: i + 1 }, (_, k) => <option key={k} value={k}>{k}</option>)}
                      </select>
                    </td>
                    <td className="px-0.5">
                      <select className="field tight w-[96px]" value={s.d} onChange={(e) => setField(i, "d", e.target.value)} data-testid={`select-dir-${i}`}>
                        {DIR_KEYS.map((k) => <option key={k} value={k}>{DIRS[k][3]}</option>)}
                      </select>
                    </td>
                    <td className="px-0.5">
                      <NumField
                        className="w-[74px]"
                        step={1}
                        min={0}
                        value={Number(fmtMm(s.l))}
                        testId={`input-length-${i}`}
                        onValue={(n) => { s.l = Math.max(0, r3(n / 1000)); st.sel = i; ui.desel = false; store.save(); }}
                      />
                    </td>
                    <td className="px-0.5">
                      <select className="field tight tnum-mono w-[70px]" value={s.dn} onChange={(e) => setField(i, "dn", e.target.value)} data-testid={`select-dn-${i}`}>
                        {dnOptions.map((z) => <option key={z} value={z}>{z}</option>)}
                      </select>
                    </td>
                    <td className="px-0.5">
                      <select className="field tight w-[108px]" value={s.s} onChange={(e) => setField(i, "s", e.target.value)} data-testid={`select-support-${i}`}>
                        {SUP.map((z) => <option key={z} value={z}>{z || "None"}</option>)}
                      </select>
                    </td>
                    <td className="rounded-r-md px-1 text-center">
                      <input type="checkbox" className="h-3.5 w-3.5 cursor-pointer accent-[hsl(var(--primary))]" checked={!s.hl} onChange={(e) => setField(i, "hl", e.target.checked)} data-testid={`checkbox-label-${i}`} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-border bg-card/60 px-4 py-6 text-center">
          <svg viewBox="0 0 80 50" className="mx-auto mb-2 h-10 w-16 text-muted-foreground/60" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M10 40 L35 26 L35 8 L62 23" strokeLinecap="round" />
            <circle cx="10" cy="40" r="2.5" fill="currentColor" />
            <circle cx="62" cy="23" r="2.5" />
          </svg>
          <p className="text-[12.5px] font-medium">No segments yet</p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">Type a run in the command line above the drawing.</p>
        </div>
      )}
      <Hint>Click a row number or pipe to select it. Hold <b>Shift</b> while clicking pipes on the drawing (or row numbers in the table) to multi-select, then Fill, change DN, or press Delete.</Hint>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all segments?</AlertDialogTitle>
            <AlertDialogDescription>
              Removes all {st.segs.length} segments and every measurement. Tables, title block and annotations stay. You can undo with Ctrl+Z.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-clear-cancel">Keep drawing</AlertDialogCancel>
            <AlertDialogAction
              data-testid="button-clear-confirm"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { st.segs = []; st.sel = 0; st.meas = []; ui.msel = null; store.all(); }}
            >
              Clear segments
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}
