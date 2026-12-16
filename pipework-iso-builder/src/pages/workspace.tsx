import { useEffect, useRef, useState } from "react";
import { FileDown, FileJson, FileSpreadsheet, FileText, FolderOpen, Image as ImageIcon, Moon, Sun, Check, AlertTriangle } from "lucide-react";
import { useIsoStore } from "@/hooks/use-iso-store";
import { fromProjectJson, fmt, takeoff } from "@/lib/iso-engine";
import { exportFile } from "@/lib/iso-exports";
import { cn } from "@/lib/utils";
import { CommandBar, DrawingCanvas } from "@/components/iso/DrawingCanvas";
import { SegmentsTable } from "@/components/iso/SegmentsTable";
import { AnnotationsPanel, ComponentsPanel, TablesPanel, TitleBlockPanel } from "@/components/iso/SidePanels";
import { TakeoffPanels } from "@/components/iso/TakeoffPanels";

type Tab = "segments" | "components" | "annotate" | "sheet";

function useTheme() {
  const [dark, setDark] = useState(() => {
    try {
      const s = localStorage.getItem("iso-theme");
      if (s) return s === "dark";
    } catch {
      /* ignore */
    }
    return false;
  });
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem("iso-theme", dark ? "dark" : "light");
    } catch {
      /* ignore */
    }
  }, [dark]);
  return [dark, setDark] as const;
}

function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
      <rect width="32" height="32" rx="6" className="fill-primary" />
      <path d="M7 22 L16 17 L16 8 L25 13" stroke="var(--iso-pipe)" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 17 L25 22" stroke="hsl(var(--primary-foreground))" strokeOpacity=".55" strokeWidth="1.2" strokeDasharray="2 2" />
      <rect x="14" y="15" width="4" height="4" fill="hsl(var(--primary-foreground))" />
    </svg>
  );
}

export default function Workspace() {
  const store = useIsoStore();
  const { st } = store;
  const [dark, setDark] = useTheme();
  const [tab, setTab] = useState<Tab>("segments");
  const [note, setNote] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const noteTimer = useRef<number | undefined>(undefined);

  const flash = (t: string, ok = true) => {
    setNote({ t, ok });
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 3200);
  };

  const doExport = async (k: "xlsx" | "csv" | "svg" | "pdf" | "json") => {
    setBusy(k);
    try {
      const name = await exportFile(st, k);
      flash("Saved " + name);
    } catch (e) {
      flash("Could not export: " + (e instanceof Error ? e.message : String(e)), false);
    } finally {
      setBusy(null);
    }
  };

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        store.replace(fromProjectJson(String(r.result)));
        flash("Project loaded");
      } catch {
        flash("That file is not a valid project file", false);
      }
    };
    r.readAsText(f);
  };

  const t = takeoff(st);
  const tabs: [Tab, string, number | null][] = [
    ["segments", "Segments", st.segs.length],
    ["components", "Components", (st.fittings || []).length],
    ["annotate", "Annotate", st.meas.length + st.ann.length],
    ["sheet", "Sheet", st.tabs.length || null],
  ];

  const exp: [("xlsx" | "csv" | "svg" | "pdf" | "json"), string, typeof FileDown][] = [
    ["xlsx", "Excel", FileSpreadsheet],
    ["csv", "CSV", FileText],
    ["svg", "SVG", ImageIcon],
    ["pdf", "PDF A4", FileDown],
    ["json", "Save", FileJson],
  ];

  return (
    <div className="blueprint-bg flex min-h-[100dvh] flex-col text-foreground">
      <header className="iso-topbar sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <div className="leading-tight">
            <h1 className="text-[15px] font-semibold tracking-tight">Piping Toolset</h1>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60">ISO Draft</p>
          </div>
        </div>
        <div className="hidden items-center gap-5 border-l border-white/15 pl-4 font-mono text-[11.5px] md:flex">
          <span><span className="text-white/55">SEG</span> <b className="ml-1 text-white">{st.segs.length}</b></span>
          <span><span className="text-white/55">PIPE</span> <b className="ml-1 text-white">{fmt(t.tot)} m</b></span>
          <span className="max-w-[220px] truncate"><span className="text-white/55">DWG</span> <b className="ml-1 text-white">{st.tb.no || "—"}{st.tb.rev ? ` / ${st.tb.rev}` : ""}</b></span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {note && (
            <span className={cn("iso-in mr-1 inline-flex items-center gap-1.5 text-[12px]", note.ok ? "text-[color:#16a34a]" : "text-destructive")} data-testid="text-export-status">
              {note.ok ? <Check className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
              {note.t}
            </span>
          )}
          <div className="iso-exportbar flex overflow-hidden rounded-md border border-white/20">
            {exp.map(([k, label, Icon]) => (
              <button key={k} type="button" disabled={!!busy} onClick={() => doExport(k)} className="inline-flex h-8 items-center gap-1.5 border-r border-border px-2.5 text-[12px] font-medium transition-colors last:border-r-0 hover:bg-secondary disabled:opacity-50" data-testid={`button-export-${k}`}>
                <Icon className={cn("h-3.5 w-3.5", busy === k && "animate-pulse")} /> {label}
              </button>
            ))}
            <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex h-8 items-center gap-1.5 px-2.5 text-[12px] font-medium transition-colors hover:bg-secondary" data-testid="button-load-project">
              <FolderOpen className="h-3.5 w-3.5" /> Load
            </button>
          </div>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={onFile} data-testid="input-load-file" />
          <button type="button" onClick={() => setDark(!dark)} title={dark ? "Light mode" : "Dark mode"} className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card transition-transform hover:bg-secondary active:scale-95" data-testid="button-theme">
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="grid flex-1 gap-2.5 p-2.5 lg:grid-cols-[minmax(380px,440px)_minmax(0,1fr)]">
        <aside className="order-2 flex min-w-0 flex-col overflow-hidden rounded-md border border-border bg-sidebar shadow-[0_2px_8px_rgba(21,55,84,.06)] lg:order-1 lg:sticky lg:top-[62px] lg:max-h-[calc(100dvh-74px)]">
          <nav className="flex border-b border-border px-2">
            {tabs.map(([k, label, n]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={cn("relative px-3 py-2.5 text-[12.5px] font-medium transition-colors", tab === k ? "text-foreground" : "text-muted-foreground hover:text-foreground")} data-testid={`tab-${k}`}>
                {label}
                {n ? <span className="ml-1.5 font-mono text-[10.5px] text-muted-foreground">{n}</span> : null}
                {tab === k && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded bg-[color:var(--iso-pipe)]" />}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === "segments" && <SegmentsTable store={store} />}
            {tab === "components" && <ComponentsPanel store={store} />}
            {tab === "annotate" && <AnnotationsPanel store={store} />}
            {tab === "sheet" && (
              <>
                <TitleBlockPanel store={store} />
                <TablesPanel store={store} />
              </>
            )}
          </div>
        </aside>

        <div className="order-1 flex min-w-0 flex-col gap-3 lg:order-2">
          <CommandBar store={store} />
          <DrawingCanvas store={store} onAnnotationOpen={() => setTab("annotate")} />
          <TakeoffPanels st={st} />
          <p className="px-1 text-[11px] text-muted-foreground">
            Excel (.xlsx) includes an embedded high-resolution image of the pipeline drawing plus formatted Take-off, Support Gaps, and Segments sheets. PDF saves one landscape A4 page; SVG opens in Inkscape, Illustrator, Visio, and CAD. Projects autosave in this browser.
          </p>
        </div>
      </main>
    </div>
  );
}
