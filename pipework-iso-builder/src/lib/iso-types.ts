export type DirKey = "up" | "down" | "right" | "left" | "back" | "forward";

export interface Seg {
  d: DirKey;
  l: number;
  dn: number;
  s: string;
  f: number;
  hl?: boolean;
  lx?: number;
  ly?: number;
}

export type ComponentCategory = "fitting" | "valve" | "support" | "equipment";

export interface Fitting {
  category: ComponentCategory;
  type: string;
  node: number;
  dn: number;
  end?: "flanged" | "threaded" | "welded";
}

export interface Meas {
  a: number;
  b: number;
  o?: number;
  ox?: number;
  oy?: number;
  c?: string;
  h?: boolean;
  end?: "tick" | "arrow";
}

export type AnnFont = "sans" | "arial" | "condensed" | "mono" | "serif" | "hand";

export interface Ann {
  k: "arrow" | "text";
  x: number;
  y: number;
  a: number;
  l: number;
  c: string;
  t: string;
  fs?: number;
  ff?: AnnFont;
  fw?: "normal" | "bold";
  bg?: string;
  sw?: number;
}

export type Cell = string | number;

export interface DrawTable {
  t: string;
  x: number;
  y: number;
  cw: number;
  rows: Cell[][];
  live?: boolean;
}

export interface TitleBlock {
  no: string;
  rev: string;
  by: string;
  date: string;
}

export type LabelMode = "seg" | "run" | "none";

export interface IsoState {
  title: string;
  sel: number;
  segs: Seg[];
  fittings?: Fitting[];
  tb: TitleBlock;
  tbl: { k: string; v: string }[];
  tt: string;
  tabs: DrawTable[];
  meas: Meas[];
  ann: Ann[];
  lm?: LabelMode;
  pn?: boolean;
  pl?: boolean;
  pt?: number;
}

export type Tool = "meas" | "arrow" | "text" | null;

export type ViewMode = "iso" | "live" | "plan" | "front" | "side";

export interface View {
  z: number;
  x: number;
  y: number;
  mode?: ViewMode;
  yaw?: number;
  pitch?: number;
}

export interface Layout {
  W: number;
  H: number;
  F: number;
  FH: number;
  ox: number;
  oy: number;
  sc: number;
  N: [number, number, number][];
  S: [number, number][];
}
