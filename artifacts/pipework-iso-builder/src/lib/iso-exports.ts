import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { jsPDF } from "jspdf";
import ExcelJS from "exceljs";
import type { IsoState } from "./iso-types";
import { DIRS, GAP_ROWS, computeLayout, fmtMm, gapCode, gapCounts, gapDns, letterFor, measInfo, nodes, rowsOf, slug, takeoff } from "./iso-engine";
import { EXPORT_PAL, IsoDrawing } from "@/components/iso/IsoDrawing";

export const EXPORT_FONT = "Inter, Arial, Helvetica, sans-serif";

export function download(name: string, data: BlobPart, mime: string) {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildCsv(st: IsoState): string {
  const N = nodes(st);
  const q = (v: unknown) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const c: string[] = [["Seg", "From pt", "To pt", "Direction", "Length mm", "DN", "Support", "Gap code", "End E mm", "End N mm", "End Up mm"].join(",")];
  st.segs.forEach((s, i) => {
    const e = N[i + 1];
    c.push([i + 1, s.f, i + 1, q(DIRS[s.d][3]), fmtMm(s.l), s.dn, q(s.s), gapCode(s), fmtMm(e[0]), fmtMm(e[1]), fmtMm(e[2])].join(","));
  });
  c.push("");
  c.push("DN,Pipe length mm");
  const t = takeoff(st);
  t.dns.forEach((k) => c.push(k + "," + fmtMm(t.by[k])));
  c.push("Total," + fmtMm(t.tot));
  c.push("");
  c.push("Gap code,Qty");
  const cc: Record<string, number> = {};
  st.segs.forEach((s) => {
    const k = gapCode(s);
    if (k) cc[k] = (cc[k] || 0) + 1;
  });
  Object.keys(cc).forEach((k) => c.push(k + "," + cc[k]));
  if (Object.keys(t.fittings).length) {
    c.push("");
    c.push("Fitting,Qty");
    Object.keys(t.fittings).sort().forEach((k) => c.push(q(k) + "," + t.fittings[k]));
  }
  if (st.meas.length) {
    c.push("");
    c.push("Measure from pt,to pt,Straight mm,Along pipe mm");
    st.meas.forEach((m) => {
      const r = measInfo(st, m, N);
      c.push([m.a, m.b, fmtMm(r.d), r.p === null ? "" : fmtMm(r.p)].join(","));
    });
  }
  c.push("");
  [["Title", st.title], ["Drawing no.", st.tb.no], ["Revision", st.tb.rev], ["Drawn by", st.tb.by], ["Date", st.tb.date]].forEach((r) => c.push(q(r[0]) + "," + q(r[1] || "")));
  st.tabs.forEach((b) => {
    c.push("");
    c.push(q(b.t || "Table"));
    rowsOf(st, b).forEach((r) => c.push(r.map(q).join(",")));
  });
  return "\ufeff" + c.join("\r\n");
}

/** Clean standalone SVG: no halos, hit targets, or node rings; resolved light colours. */
export function buildSvg(st: IsoState, scale = 2): { svg: string; w: number; h: number } {
  const L = computeLayout(st);
  let svg = renderToStaticMarkup(createElement(IsoDrawing, { st, L, pal: EXPORT_PAL, exportMode: true, fontFamily: EXPORT_FONT }));
  svg = svg.replace(/^<svg /, `<svg width="${L.W * scale}" height="${L.FH * scale}" `);
  return { svg: '<?xml version="1.0" encoding="UTF-8"?>\n' + svg, w: L.W, h: L.FH };
}

function svgToCanvas(svg: string, w: number, h: number, sc: number): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas");
      cv.width = Math.round(w * sc);
      cv.height = Math.round(h * sc);
      const cx = cv.getContext("2d");
      if (!cx) return reject(new Error("Canvas not available"));
      cx.fillStyle = "#ffffff";
      cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, 0, 0, cv.width, cv.height);
      resolve(cv);
    };
    img.onerror = () => reject(new Error("Could not render the drawing"));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}

export async function buildPdf(st: IsoState): Promise<Blob> {
  const { svg, w, h } = buildSvg(st, 1);
  const cv = await svgToCanvas(svg, w, h, 4);
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
  const PW = pdf.internal.pageSize.getWidth();
  const PH = pdf.internal.pageSize.getHeight();
  const M = 28;
  const k = Math.min((PW - 2 * M) / w, (PH - 2 * M) / h);
  const dw = w * k, dh = h * k;
  pdf.setProperties({ title: st.title || "Pipework ISO", creator: "Pipework ISO Builder" });
  pdf.addImage(cv.toDataURL("image/png"), "PNG", (PW - dw) / 2, (PH - dh) / 2, dw, dh, undefined, "FAST");
  return pdf.output("blob");
}

export async function buildXlsx(st: IsoState): Promise<Blob> {
  const { svg, w, h } = buildSvg(st, 1);
  const cv = await svgToCanvas(svg, w, h, 3);
  const pngBase64 = cv.toDataURL("image/png");

  const wb = new ExcelJS.Workbook();
  wb.creator = "Pipework ISO Builder";
  wb.created = new Date();

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFD1D5DB" } },
    left: { style: "thin", color: { argb: "FFD1D5DB" } },
    bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
    right: { style: "thin", color: { argb: "FFD1D5DB" } },
  };
  const headerFill: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4ED8" } };
  const subHeaderFill: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } };
  const headerFont: Partial<ExcelJS.Font> = { bold: true, color: { argb: "FFFFFFFF" }, size: 10, name: "Calibri" };

  // Sheet 1: Drawing & Take-off (includes embedded pipeline drawing image)
  const ws1 = wb.addWorksheet("Drawing & Take-off", {
    pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws1.columns = [
    { width: 24 }, { width: 14 }, { width: 12 }, { width: 12 }, { width: 12 },
    { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 },
  ];

  ws1.mergeCells("A1:J1");
  const titleCell = ws1.getCell("A1");
  titleCell.value = st.title || "Pipework Isometric Drawing";
  titleCell.font = { bold: true, size: 15, name: "Calibri", color: { argb: "FF111827" } };
  ws1.getRow(1).height = 26;

  ws1.getRow(2).values = [
    "Drawing No.", st.tb.no || "—",
    "Revision", st.tb.rev || "—",
    "Drawn By", st.tb.by || "—",
    "Date", st.tb.date || "—",
  ];
  [1, 3, 5, 7].forEach((ci) => {
    ws1.getCell(2, ci).font = { bold: true, size: 10, color: { argb: "FF4B5563" } };
  });

  // Embed crisp pipeline drawing PNG
  const imgW = 780;
  const imgH = Math.round(imgW * (h / w));
  const imgId = wb.addImage({ base64: pngBase64, extension: "png" });
  ws1.addImage(imgId, { tl: { col: 0, row: 3 }, ext: { width: imgW, height: imgH } });

  // Place Take-off & Support Gaps tables cleanly below the drawing image
  let r = Math.ceil(imgH / 20) + 5;
  const tk = takeoff(st);

  ws1.getCell(r, 1).value = "Material Take-off";
  ws1.getCell(r, 1).font = { bold: true, size: 12, color: { argb: "FF111827" } };
  r++;

  const tkHead = ws1.getRow(r);
  tkHead.values = ["Item", "Qty"];
  [1, 2].forEach((ci) => {
    const cell = tkHead.getCell(ci);
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.border = thinBorder;
  });
  r++;

  tk.dns.forEach((d) => {
    const row = ws1.getRow(r);
    row.values = [`DN${d} pipe`, `${fmtMm(tk.by[d])} mm`];
    [1, 2].forEach((ci) => { row.getCell(ci).border = thinBorder; });
    row.getCell(2).alignment = { horizontal: "right" };
    r++;
  });
  const totRow = ws1.getRow(r);
  totRow.values = ["Total pipe", `${fmtMm(tk.tot)} mm`];
  [1, 2].forEach((ci) => {
    const cell = totRow.getCell(ci);
    cell.font = { bold: true };
    cell.fill = subHeaderFill;
    cell.border = thinBorder;
  });
  totRow.getCell(2).alignment = { horizontal: "right" };
  r++;

  Object.keys(tk.sup).forEach((k) => {
    const row = ws1.getRow(r);
    row.values = [k, tk.sup[k]];
    [1, 2].forEach((ci) => { row.getCell(ci).border = thinBorder; });
    row.getCell(2).alignment = { horizontal: "right" };
    r++;
  });
  const fittingItems = Object.keys(tk.fittings).sort();
  if (fittingItems.length) {
    const fittingHeading = ws1.getRow(r);
    fittingHeading.getCell(1).value = "Fittings";
    fittingHeading.getCell(1).font = { bold: true, size: 11 };
    r++;
    fittingItems.forEach((k) => {
      const row = ws1.getRow(r);
      row.values = [k, tk.fittings[k]];
      [1, 2].forEach((ci) => { row.getCell(ci).border = thinBorder; });
      row.getCell(2).alignment = { horizontal: "right" };
      r++;
    });
  }

  // Support Gaps matrix
  const dns = gapDns(st);
  if (dns.length) {
    r++;
    ws1.getCell(r, 1).value = "Support Gaps (Anchor / Slider)";
    ws1.getCell(r, 1).font = { bold: true, size: 12, color: { argb: "FF111827" } };
    r++;

    const g = gapCounts(st);
    const gpHead = ws1.getRow(r);
    const headVals = ["Gap", ...dns.flatMap((d) => [`DN${d}`, "Qty"])];
    gpHead.values = headVals;
    headVals.forEach((_, idx) => {
      const cell = gpHead.getCell(idx + 1);
      cell.fill = headerFill;
      cell.font = headerFont;
      cell.border = thinBorder;
    });
    r++;

    GAP_ROWS.forEach(([k, lbl]) => {
      const row = ws1.getRow(r);
      const vals = [lbl, ...dns.flatMap((d) => [letterFor(d) + k, g[d + "_" + k] || 0])];
      row.values = vals;
      vals.forEach((_, idx) => { row.getCell(idx + 1).border = thinBorder; });
      r++;
    });
  }

  // Sheet 2: Segments & Data
  const ws2 = wb.addWorksheet("Segments & Data", {
    pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const segHeaders = ["Seg", "From pt", "To pt", "Direction", "Length (mm)", "DN", "End point", "Gap code", "End E (mm)", "End N (mm)", "End Up (mm)"];
  ws2.columns = [
    { width: 7 }, { width: 9 }, { width: 8 }, { width: 14 }, { width: 12 },
    { width: 8 }, { width: 24 }, { width: 10 }, { width: 11 }, { width: 11 }, { width: 11 },
  ];
  const sh = ws2.getRow(1);
  sh.values = segHeaders;
  segHeaders.forEach((_, idx) => {
    const cell = sh.getCell(idx + 1);
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.border = thinBorder;
  });

  const N = nodes(st);
  let r2 = 2;
  st.segs.forEach((s, i) => {
    const e = N[i + 1];
    const row = ws2.getRow(r2);
    row.values = [i + 1, s.f, i + 1, DIRS[s.d][3], Number(fmtMm(s.l)), s.dn, s.s || "", gapCode(s), Number(fmtMm(e[0])), Number(fmtMm(e[1])), Number(fmtMm(e[2]))];
    segHeaders.forEach((_, idx) => { row.getCell(idx + 1).border = thinBorder; });
    [5, 9, 10, 11].forEach((ci) => { row.getCell(ci).numFmt = "0.###"; });
    r2++;
  });

  if (st.meas.length) {
    r2++;
    ws2.getCell(r2, 1).value = "Measurements";
    ws2.getCell(r2, 1).font = { bold: true, size: 11 };
    r2++;
    const mh = ws2.getRow(r2);
    const mCols = ["From pt", "To pt", "Straight (mm)", "Along pipe (mm)"];
    mh.values = mCols;
    mCols.forEach((_, idx) => {
      const cell = mh.getCell(idx + 1);
      cell.fill = headerFill;
      cell.font = headerFont;
      cell.border = thinBorder;
    });
    r2++;
    st.meas.forEach((m) => {
      const info = measInfo(st, m, N);
      const row = ws2.getRow(r2);
      row.values = [m.a, m.b, Number(fmtMm(info.d)), info.p === null ? "" : Number(fmtMm(info.p))];
      mCols.forEach((_, idx) => { row.getCell(idx + 1).border = thinBorder; });
      [3, 4].forEach((ci) => { row.getCell(ci).numFmt = "0.###"; });
      r2++;
    });
  }

  st.tabs.forEach((b) => {
    r2++;
    ws2.getCell(r2, 1).value = b.t || "Table";
    ws2.getCell(r2, 1).font = { bold: true, size: 11 };
    r2++;
    rowsOf(st, b).forEach((tr, ri) => {
      const row = ws2.getRow(r2);
      row.values = tr.map((c) => c);
      tr.forEach((_, idx) => {
        const cell = row.getCell(idx + 1);
        cell.border = thinBorder;
        if (ri === 0 && b.live) {
          cell.fill = subHeaderFill;
          cell.font = { bold: true };
        }
      });
      r2++;
    });
  });

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export async function exportFile(st: IsoState, kind: "xlsx" | "csv" | "svg" | "pdf" | "json"): Promise<string> {
  const base = slug(st);
  if (kind === "xlsx") download(base + ".xlsx", await buildXlsx(st), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  else if (kind === "csv") download(base + ".csv", buildCsv(st), "text/csv;charset=utf-8");
  else if (kind === "svg") download(base + ".svg", buildSvg(st).svg, "image/svg+xml;charset=utf-8");
  else if (kind === "json") download(base + ".json", JSON.stringify(st, null, 1), "application/json");
  else download(base + ".pdf", await buildPdf(st), "application/pdf");
  return base + "." + kind;
}
