import type { IsoState } from "@/lib/iso-types";
import { GAP_ROWS, fmt, gapCounts, gapDns, letterFor, takeoff } from "@/lib/iso-engine";

export function TakeoffPanels({ st }: { st: IsoState }) {
  const t = takeoff(st);
  const dns = gapDns(st);
  const g = gapCounts(st);
  const maxL = Math.max(0.001, ...t.dns.map((d) => t.by[d]));
  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <div className="rounded-lg border border-border bg-card p-4" data-testid="panel-takeoff">
        <h2 className="panel-h mb-3">Take-off</h2>
        {t.dns.length || Object.keys(t.sup).length || Object.keys(t.fittings).length ? (
          <table className="w-full text-[12.5px]">
            <tbody>
              {t.dns.map((d) => (
                <tr key={d} className="border-b border-border/70">
                  <td className="py-1.5 pr-2">
                    DN{d} pipe
                    <div className="mt-1 h-1 rounded-full bg-secondary">
                      <div className="h-1 rounded-full bg-[color:var(--iso-pipe)] transition-[width] duration-300" style={{ width: `${(t.by[d] / maxL) * 100}%` }} />
                    </div>
                  </td>
                  <td className="py-1.5 text-right font-mono" data-testid={`text-takeoff-dn${d}`}>{fmt(t.by[d])} m</td>
                </tr>
              ))}
              <tr className="border-b-2 border-foreground/70 font-semibold">
                <td className="py-2">Total pipe</td>
                <td className="py-2 text-right font-mono" data-testid="text-takeoff-total">{fmt(t.tot)} m</td>
              </tr>
              {Object.keys(t.sup).map((k) => (
                <tr key={k} className="border-b border-border/70 last:border-0">
                  <td className="py-1.5">{k}</td>
                  <td className="py-1.5 text-right font-mono">{t.sup[k]}</td>
                </tr>
              ))}
              {Object.keys(t.fittings).sort().map((k) => (
                <tr key={k} className="border-b border-border/70 last:border-0">
                  <td className="py-1.5">{k}</td>
                  <td className="py-1.5 text-right font-mono">{t.fittings[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-[12px] text-muted-foreground">Pipe lengths, support counts and fitting quantities appear as you draw.</p>
        )}
      </div>
      <div className="rounded-lg border border-border bg-card p-4" data-testid="panel-gaps">
        <h2 className="panel-h mb-3">Support gaps · anchor / slider</h2>
        {dns.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-left text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">
                  <th className="pb-2 pr-3 font-semibold">Gap</th>
                  {dns.map((d) => (
                    <th key={d} colSpan={2} className="pb-2 pr-3 font-semibold">DN{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {GAP_ROWS.map(([k, lbl]) => (
                  <tr key={k} className="border-t border-border/70">
                    <td className="py-1.5 pr-3">{lbl}</td>
                    {dns.map((d) => {
                      const q = g[d + "_" + k] || 0;
                      return [
                        <td key={d + "c"} className="py-1.5 pr-1 font-mono font-semibold">{letterFor(d)}{k}</td>,
                        <td key={d + "q"} className={`py-1.5 pr-3 font-mono ${q ? "" : "text-muted-foreground/60"}`}>{q}</td>,
                      ];
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-[12px] text-muted-foreground">No anchors or sliders set yet.</p>
        )}
        <p className="mt-3 text-[11px] text-muted-foreground">A = DN100, B = DN80, C = DN65, others DN&lt;size&gt;-. 0 = anchor, 5 = 0–5 mm gap, 10 = 5–10 mm gap.</p>
      </div>
    </div>
  );
}
