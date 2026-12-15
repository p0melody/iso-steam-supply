import { useState } from "react";
import { ArrowUpRight, Bold, Columns2, Eye, EyeOff, Highlighter, Plus, Ruler, Table2, Trash2, Type, Minus, ClipboardList, Grid3x3 } from "lucide-react";
import type { IsoStore } from "@/hooks/use-iso-store";
import type { AnnFont, Cell, ComponentCategory } from "@/lib/iso-types";
import { ANN_FONTS, ANN_FONT_KEYS, activePoint, fmt, measInfo, nodes } from "@/lib/iso-engine";
import { Hint, IconBtn, NumField, Section } from "./fields";
import { ANN_DEFAULT, MEAS_DEFAULT } from "./IsoDrawing";

export function AnnotationsPanel({ store }: { store: IsoStore }) {
  const { st, ui } = store;
  const N = nodes(st);
  const empty = !st.meas.length && !st.ann.length;
  return (
    <Section
      title="Measurements, arrows & text"
      aside={
        <div className="flex gap-1">
          <IconBtn title="Measure between two points" active={ui.tool === "meas"} onClick={() => store.setTool("meas")} testId="button-side-measure"><Ruler className="h-3.5 w-3.5" /></IconBtn>
          <IconBtn title="Place arrow" active={ui.tool === "arrow"} onClick={() => store.setTool("arrow")} testId="button-side-arrow"><ArrowUpRight className="h-3.5 w-3.5" /></IconBtn>
          <IconBtn title="Place text" active={ui.tool === "text"} onClick={() => store.setTool("text")} testId="button-side-text"><Type className="h-3.5 w-3.5" /></IconBtn>
        </div>
      }
    >
      {empty && <div className="rounded-md border border-dashed border-border px-3 py-4 text-center text-[12px] text-muted-foreground">Nothing yet. Use Measure, Arrow or Text above the drawing.</div>}
      <div className="space-y-1.5">
        {st.meas.map((m, i) => {
          const r = measInfo(st, m, N);
          return (
            <div key={"m" + i} className={`iso-in flex items-center gap-1.5 rounded-md border px-2 py-1.5 ${ui.msel === i ? "border-[color:var(--iso-sel)] bg-[color-mix(in_srgb,var(--iso-sel)_10%,transparent)]" : "border-border bg-card"}`} data-testid={`row-measure-${i}`}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: m.c || MEAS_DEFAULT }} />
              <span className="flex-1 text-[12px]">
                <span className="text-muted-foreground">Pt</span> <span className="font-mono">{m.a}</span> <span className="text-muted-foreground">to</span> <span className="font-mono">{m.b}</span>
                <span className="ml-2 font-mono font-semibold">{fmt(r.d)} m</span>
                {r.p !== null && Math.abs(r.p - r.d) > 0.0005 && <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">({fmt(r.p)} m along pipe)</span>}
              </span>
              <select
                className="field tight !w-auto text-[11px]"
                title="Dimension end style"
                value={m.end || "tick"}
                onChange={(e) => { m.end = e.target.value as "tick" | "arrow"; store.save(true); }}
                data-testid={`select-measure-end-${i}`}
              >
                <option value="tick">Ticks</option>
                <option value="arrow">Arrows</option>
              </select>
              <input type="color" className="h-6 w-7 cursor-pointer rounded border border-border bg-transparent p-0" value={m.c || MEAS_DEFAULT} title="Colour" onChange={(e) => { m.c = e.target.value; store.save(); }} data-testid={`input-measure-color-${i}`} />
              <IconBtn className="h-6 px-1.5" title={m.h ? "Show" : "Hide"} onClick={() => { m.h = !m.h; store.all(); }} testId={`button-measure-hide-${i}`}>{m.h ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</IconBtn>
              <IconBtn className="h-6 px-1.5" danger title="Delete" onClick={() => { ui.msel = null; st.meas.splice(i, 1); store.all(); }} testId={`button-measure-delete-${i}`}><Trash2 className="h-3.5 w-3.5" /></IconBtn>
            </div>
          );
        })}
        {st.ann.map((a, i) => (
          <div
            key={"a" + i}
            onClick={() => { ui.asel = i; ui.msel = null; store.bump(); }}
            className={`iso-in space-y-1.5 rounded-md border px-2 py-2 ${ui.asel === i ? "border-[color:var(--iso-sel)] bg-[color-mix(in_srgb,var(--iso-sel)_10%,transparent)]" : "border-border bg-card"}`}
            data-testid={`row-annotation-${i}`}
          >
            <div className="flex items-start gap-1.5">
              {a.k === "arrow" ? <ArrowUpRight className="mt-1.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : <Type className="mt-1.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
              {a.k === "text" ? (
                <textarea
                  id={`ann-text-${i}`}
                  rows={Math.min(4, Math.max(1, (a.t || "").split("\n").length))}
                  className="field tight flex-1 resize-y py-1 leading-snug"
                  placeholder="Text (Enter for new line)"
                  value={a.t || ""}
                  onChange={(e) => { a.t = e.target.value; store.save(); }}
                  data-testid={`input-annotation-text-${i}`}
                />
              ) : (
                <input
                  id={`ann-text-${i}`}
                  className="field tight flex-1"
                  placeholder="Arrow label (optional)"
                  value={a.t || ""}
                  onChange={(e) => { a.t = e.target.value; store.save(); }}
                  data-testid={`input-annotation-text-${i}`}
                />
              )}
              <input type="color" className="h-7 w-7 shrink-0 cursor-pointer rounded border border-border bg-transparent p-0" value={a.c || ANN_DEFAULT} title="Colour" onChange={(e) => { a.c = e.target.value; store.save(); }} />
              <IconBtn className="h-7 px-1.5" danger title="Delete" onClick={(e) => { e.stopPropagation(); if (ui.asel === i) ui.asel = null; st.ann.splice(i, 1); store.all(); }} testId={`button-annotation-delete-${i}`}><Trash2 className="h-3.5 w-3.5" /></IconBtn>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pl-5 text-[11px]">
              <select className="field tight !w-auto max-w-[130px]" title="Font family" value={a.ff || "sans"} onChange={(e) => { a.ff = e.target.value as AnnFont; store.save(true); }}>
                {ANN_FONT_KEYS.map((fk) => <option key={fk} value={fk}>{ANN_FONTS[fk].label}</option>)}
              </select>
              <NumField className="w-12" title="Font size (px)" min={7} max={48} value={a.fs || (a.k === "text" ? 13 : 12)} onValue={(n) => { a.fs = Math.min(48, Math.max(7, n || 12)); store.save(); }} />
              <IconBtn className="h-6 px-1.5" title="Bold" active={a.fw !== "normal"} onClick={() => { a.fw = a.fw === "normal" ? "bold" : "normal"; store.save(true); }}><Bold className="h-3 w-3" /></IconBtn>
              {a.k === "text" && (
                <>
                  <IconBtn className="h-6 px-1.5" title="Highlight box" active={!!a.bg} onClick={() => { a.bg = a.bg ? "" : "#fde047"; store.save(true); }}><Highlighter className="h-3 w-3" /></IconBtn>
                  {a.bg && <input type="color" className="h-6 w-6 cursor-pointer rounded border border-border bg-transparent p-0" title="Highlight colour" value={a.bg} onChange={(e) => { a.bg = e.target.value; store.save(); }} />}
                </>
              )}
              {a.k === "arrow" && (
                <>
                  <span className="text-muted-foreground">Len</span>
                  <NumField className="w-12" title="Arrow length (px)" min={5} value={a.l} onValue={(n) => { a.l = Math.max(5, n || 5); store.save(); }} />
                  <span className="text-muted-foreground">Deg</span>
                  <NumField className="w-12" title="Angle (0 = right, 90 = down)" value={a.a} onValue={(n) => { a.a = n || 0; store.save(); }} />
                  <span className="text-muted-foreground">Size</span>
                  <NumField className="w-12" title="Arrow thickness & head size" min={1} max={10} step={0.5} value={a.sw || 2} onValue={(n) => { a.sw = Math.min(10, Math.max(1, n || 2)); store.save(); }} />
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <Hint>Click Arrow or Text above the drawing, click anywhere to place it, then drag it to reposition. Click any annotation on the drawing to adjust its font, size, colour, highlight box, or arrow thickness.</Hint>
    </Section>
  );
}

export function TitleBlockPanel({ store }: { store: IsoStore }) {
  const { st } = store;
  const f = (k: "no" | "rev" | "by" | "date", ph: string, cls = "") => (
    <input className={`field ${cls}`} placeholder={ph} value={st.tb[k] || ""} onChange={(e) => { st.tb[k] = e.target.value; store.save(); }} data-testid={`input-tb-${k}`} />
  );
  return (
    <Section title="Title & title block">
      <input className="field mb-2 font-medium" placeholder="Drawing title" value={st.title} onChange={(e) => { st.title = e.target.value; store.save(); }} data-testid="input-title" />
      <div className="mb-2 flex gap-2">{f("no", "Drawing no.")}{f("rev", "Rev", "max-w-20")}</div>
      <div className="flex gap-2">{f("by", "Drawn by")}{f("date", "Date")}</div>
    </Section>
  );
}

const CRITERIA = ["Pressure", "Temperature", "Content", "Design code", "Insulation", "Corrosion allowance", "Testing", "X-ray requirements"];

export function TablesPanel({ store }: { store: IsoStore }) {
  const { st } = store;
  const addTab = (t: string, rows: Cell[][], cw?: number, live?: boolean) => {
    const k = st.tabs.length, c = cw || 110;
    st.tabs.push({ t, x: Math.max(10, 880 - rows[0].length * c), y: 50 + 40 * k, cw: c, rows: live ? [] : rows, ...(live ? { live: true } : {}) });
    store.save(true);
  };
  return (
    <Section title="Tables on drawing">
      <div className="mb-3 flex flex-wrap gap-1.5">
        <IconBtn title="Add blank table" onClick={() => addTab("Table", [["", ""], ["", ""], ["", ""]])} testId="button-add-table"><Table2 className="h-3.5 w-3.5" /> Table</IconBtn>
        <IconBtn title="Design criteria preset" onClick={() => addTab("Design criteria", CRITERIA.map((k) => [k, ""]))} testId="button-add-criteria"><ClipboardList className="h-3.5 w-3.5" /> Design criteria</IconBtn>
        <IconBtn title="Live support gap table" onClick={() => addTab("Support gaps", [["GAP", "", "", "", "", "", ""]], 70, true)} testId="button-add-gaps"><Grid3x3 className="h-3.5 w-3.5" /> Gap table</IconBtn>
      </div>
      <div className="space-y-3">
        {st.tabs.map((b, i) => {
          const n = Math.max(1, ...b.rows.map((r) => r.length));
          const act = (a: string) => {
            if (b.live && a !== "del") return;
            if (a === "row") b.rows.push(Array(n).fill(""));
            else if (a === "rrow" && b.rows.length > 1) b.rows.pop();
            else if (a === "col") b.rows.forEach((r) => r.push(""));
            else if (a === "rcol" && n > 1) b.rows.forEach((r) => r.pop());
            else if (a === "del") st.tabs.splice(i, 1);
            store.save(true);
          };
          return (
            <div key={i} className="iso-in rounded-md border border-border bg-card p-2.5" data-testid={`card-table-${i}`}>
              <div className="mb-2 flex gap-1.5">
                <input className="field tight flex-1 font-semibold" placeholder="Table heading" value={b.t || ""} onChange={(e) => { b.t = e.target.value; store.save(); }} data-testid={`input-table-title-${i}`} />
                <div className="flex items-center gap-1">
                  <Columns2 className="h-3.5 w-3.5 text-muted-foreground" />
                  <NumField className="w-16" title="Column width" step={10} min={40} value={b.cw || 100} onValue={(v) => { b.cw = Math.max(40, v || 100); store.save(); }} />
                </div>
              </div>
              {b.live ? (
                <p className="rounded bg-secondary/70 px-2 py-1.5 text-[11.5px] text-muted-foreground">Live table: every DN with anchors or sliders appears here, quantities update as you draw.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <tbody>
                      {b.rows.map((r, ri) => (
                        <tr key={ri}>
                          {r.map((c, ci) => (
                            <td key={ci} className="p-0.5">
                              <input className="field tight min-w-[70px]" value={String(c)} onChange={(e) => { b.rows[ri][ci] = e.target.value; store.save(); }} data-testid={`input-cell-${i}-${ri}-${ci}`} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="mt-2 flex flex-wrap gap-1">
                <IconBtn className="h-6 px-1.5 text-[11px]" disabled={b.live} onClick={() => act("row")} testId={`button-row-add-${i}`}><Plus className="h-3 w-3" /> Row</IconBtn>
                <IconBtn className="h-6 px-1.5 text-[11px]" disabled={b.live} onClick={() => act("rrow")} testId={`button-row-remove-${i}`}><Minus className="h-3 w-3" /> Row</IconBtn>
                <IconBtn className="h-6 px-1.5 text-[11px]" disabled={b.live} onClick={() => act("col")} testId={`button-col-add-${i}`}><Plus className="h-3 w-3" /> Col</IconBtn>
                <IconBtn className="h-6 px-1.5 text-[11px]" disabled={b.live} onClick={() => act("rcol")} testId={`button-col-remove-${i}`}><Minus className="h-3 w-3" /> Col</IconBtn>
                <IconBtn className="ml-auto h-6 px-1.5 text-[11px]" danger onClick={() => act("del")} testId={`button-table-delete-${i}`}><Trash2 className="h-3 w-3" /> Delete</IconBtn>
              </div>
            </div>
          );
        })}
      </div>
      <Hint>Drag a table on the drawing to move it.</Hint>
    </Section>
  );
}

const COMPONENTS: Record<ComponentCategory, { label: string; items: string[] }> = {
  fitting: { label: "Fittings", items: ["Tee", "Flange WN", "Flange SO", "Cap", "Elbow 90°", "Elbow 45°", "Reducer concentric", "Reducer eccentric"] },
  valve: { label: "Valves", items: ["Gate", "Globe", "Ball", "Check", "Butterfly", "Plug", "Needle", "Diaphragm", "3-Way", "Y-Strainer", "Control", "Relief"] },
  support: { label: "Supports", items: ["Anchor", "Guide", "Rest shoe", "Hanger", "Spring support"] },
  equipment: { label: "Equipment", items: ["Steam trap", "Flow meter", "Strainer", "Pump", "Heat exchanger"] },
};

export function ComponentsPanel({ store }: { store: IsoStore }) {
  const { st } = store;
  const [category, setCategory] = useState<ComponentCategory>("fitting");
  const [end, setEnd] = useState<"flanged" | "threaded" | "welded">("flanged");
  const node = activePoint(st);
  const segIndex = node > 0 ? node - 1 : st.segs.findIndex((seg) => seg.f === node);
  const selectedSeg = st.segs[segIndex];
  const canPlace = category !== "valve" || !!selectedSeg;

  const add = (type: string) => {
    if (!canPlace) return;
    st.fittings = [...(st.fittings || []), {
      category,
      type,
      node,
      dn: selectedSeg?.dn || st.segs[st.sel]?.dn || 100,
      ...(category === "valve" ? { end } : {}),
    }];
    store.all();
  };

  return (
    <Section title="Pipe components">
      <div className="mb-2 flex border-b border-border">
        {(Object.keys(COMPONENTS) as ComponentCategory[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setCategory(key)}
            className={`relative px-2.5 py-2 text-[12px] font-medium ${category === key ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            data-testid={`tab-components-${key}`}
          >
            {COMPONENTS[key].label}
            {category === key && <span className="absolute inset-x-1 -bottom-px h-0.5 bg-[color:var(--iso-pipe)]" />}
          </button>
        ))}
      </div>
      {category === "valve" && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">End connection</span>
          <select className="field tight !w-auto" value={end} onChange={(e) => setEnd(e.target.value as typeof end)} data-testid="select-valve-end">
            <option value="flanged">Flanged</option>
            <option value="threaded">Threaded</option>
            <option value="welded">Welded</option>
          </select>
        </div>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        {COMPONENTS[category].items.map((item) => (
          <button
            key={item}
            type="button"
            disabled={!canPlace}
            onClick={() => add(item)}
            className="min-h-9 rounded-sm border border-border bg-card px-2 text-[12px] font-semibold transition-colors hover:border-primary hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-45"
            data-testid={`button-component-${item.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
          >
            {item}
          </button>
        ))}
      </div>
      <Hint>
        {category === "valve"
          ? selectedSeg ? `Inline valves are placed on the pipe connected to PT ${node}.` : "Add a pipe segment and pick one of its end points to place an inline valve."
          : `Adds to the picked node PT ${node}. Pick another point on the drawing to change its position.`}
      </Hint>
      {(st.fittings || []).length > 0 && (
        <div className="mt-3 space-y-1.5">
          {(st.fittings || []).map((component, i) => (
            <div key={`${component.category}-${i}`} className="flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1.5 text-[11.5px]" data-testid={`row-component-${i}`}>
              <span className="min-w-0 flex-1 truncate font-medium">{component.type}</span>
              <span className="text-muted-foreground">PT {component.node} · DN{component.dn}</span>
              <IconBtn className="h-6 px-1.5" danger title={`Remove ${component.type}`} onClick={() => { st.fittings?.splice(i, 1); store.all(); }} testId={`button-component-delete-${i}`}><Trash2 className="h-3.5 w-3.5" /></IconBtn>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
