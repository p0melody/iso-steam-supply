import { useCallback, useMemo, useRef, useState } from "react";
import type { IsoState, Tool, View } from "@/lib/iso-types";
import { STORAGE_KEY, hydrate, loadStored, snapshot } from "@/lib/iso-engine";

export interface UiState {
  tool: Tool;
  pend: number | null;
  msel: number | null;
  asel: number | null;
  multi: number[];
  desel: boolean;
  view: View;
}

export interface IsoStore {
  st: IsoState;
  ui: UiState;
  version: number;
  canUndo: boolean;
  canRedo: boolean;
  /** Re-render only. */
  bump: () => void;
  /** Persist + history (force = new undo step). */
  save: (force?: boolean) => void;
  /** Equivalent of the original all(): reset active point override, reselect, save as an undo step. */
  all: () => void;
  undo: () => void;
  redo: () => void;
  replace: (next: IsoState) => void;
  setTool: (t: Tool) => void;
}

export function useIsoStore(): IsoStore {
  const stRef = useRef<IsoState>(null as unknown as IsoState);
  if (stRef.current === null) stRef.current = loadStored();
  const uiRef = useRef<UiState>({ tool: null, pend: null, msel: null, asel: null, multi: [], desel: false, view: { z: 1, x: 0, y: 0, mode: "iso" } });
  const hist = useRef<{ cur: string | null; undo: string[]; redo: string[]; lastT: number }>({ cur: null, undo: [], redo: [], lastT: 0 });
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);

  const histPush = useCallback((force?: boolean) => {
    const h = hist.current;
    const j = snapshot(stRef.current);
    if (h.cur === null) {
      h.cur = j;
      return;
    }
    if (j === h.cur) return;
    const t = Date.now();
    if (force || t - h.lastT > 800 || !h.undo.length) {
      h.undo.push(h.cur);
      if (h.undo.length > 300) h.undo.shift();
    }
    h.cur = j;
    h.lastT = t;
    h.redo = [];
  }, []);

  const save = useCallback(
    (force?: boolean) => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stRef.current));
      } catch {
        /* quota */
      }
      histPush(force);
      bump();
    },
    [histPush, bump],
  );

  if (hist.current.cur === null) hist.current.cur = snapshot(stRef.current);

  const all = useCallback(() => {
    stRef.current.pt = undefined;
    uiRef.current.desel = false;
    save(true);
  }, [save]);

  const restore = useCallback(
    (j: string) => {
      const sl = stRef.current.sel | 0;
      const st = hydrate(JSON.parse(j));
      st.sel = Math.max(0, Math.min(sl, st.segs.length - 1));
      stRef.current = st;
      hist.current.cur = j;
      hist.current.lastT = 0;
      uiRef.current.pend = null;
      uiRef.current.msel = null;
      uiRef.current.asel = null;
      uiRef.current.multi = [];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
      } catch {
        /* quota */
      }
      bump();
    },
    [bump],
  );

  const undo = useCallback(() => {
    const h = hist.current;
    if (!h.undo.length || h.cur === null) return;
    h.redo.push(h.cur);
    restore(h.undo.pop()!);
  }, [restore]);

  const redo = useCallback(() => {
    const h = hist.current;
    if (!h.redo.length || h.cur === null) return;
    h.undo.push(h.cur);
    restore(h.redo.pop()!);
  }, [restore]);

  const replace = useCallback(
    (next: IsoState) => {
      stRef.current = next;
      hist.current = { cur: null, undo: [], redo: [], lastT: 0 };
      uiRef.current = { ...uiRef.current, pend: null, msel: null, asel: null, multi: [], desel: false };
      save(true);
    },
    [save],
  );

  const setTool = useCallback(
    (t: Tool) => {
      const u = uiRef.current;
      u.tool = u.tool === t ? null : t;
      u.pend = null;
      bump();
    },
    [bump],
  );

  return useMemo(
    () => ({
      st: stRef.current,
      ui: uiRef.current,
      version,
      canUndo: hist.current.undo.length > 0,
      canRedo: hist.current.redo.length > 0,
      bump,
      save,
      all,
      undo,
      redo,
      replace,
      setTool,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  );
}
