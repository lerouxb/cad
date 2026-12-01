export type ThemeMode = "day" | "night";
export type Highlight = "yellow" | "pink" | "blue" | "green";

export interface ThemeSettings {
  mode: ThemeMode;
  highlight: Highlight;
}

export const THEME_KEY = "cad.theme";
export const HIGHLIGHT_KEY = "cad.highlight";

export const DEFAULT_THEME: ThemeSettings = { mode: "day", highlight: "yellow" };

const HIGHLIGHTERS: Record<
  Highlight,
  { day: string; night: string; daySoft: string; nightSoft: string; ink: string }
> = {
  yellow: {
    day: "#ddff00",
    night: "#d8ff3e",
    daySoft: "rgba(221, 255, 0, 0.42)",
    nightSoft: "rgba(216, 255, 62, 0.32)",
    ink: "#101010",
  },
  pink: {
    day: "#ff5cbc",
    night: "#ff79c9",
    daySoft: "rgba(255, 92, 188, 0.36)",
    nightSoft: "rgba(255, 121, 201, 0.3)",
    ink: "#101010",
  },
  blue: {
    day: "#3ec8ff",
    night: "#48d0ff",
    daySoft: "rgba(62, 200, 255, 0.36)",
    nightSoft: "rgba(72, 208, 255, 0.3)",
    ink: "#101010",
  },
  green: {
    day: "#45f08a",
    night: "#53ff98",
    daySoft: "rgba(69, 240, 138, 0.36)",
    nightSoft: "rgba(83, 255, 152, 0.3)",
    ink: "#101010",
  },
};

export function loadTheme(): ThemeSettings {
  try {
    const mode = localStorage.getItem(THEME_KEY) === "night" ? "night" : "day";
    const raw = localStorage.getItem(HIGHLIGHT_KEY);
    const highlight: Highlight =
      raw === "pink" || raw === "blue" || raw === "green" || raw === "yellow"
        ? raw
        : DEFAULT_THEME.highlight;
    return { mode, highlight };
  } catch {
    return DEFAULT_THEME;
  }
}

export function applyTheme(settings: ThemeSettings): void {
  const root = document.documentElement;
  root.dataset.theme = settings.mode;
  root.dataset.highlight = settings.highlight;
  root.style.colorScheme = settings.mode === "night" ? "dark" : "light";
  root.style.backgroundColor = settings.mode === "night" ? "#151617" : "#ffffff";
  try {
    localStorage.setItem(THEME_KEY, settings.mode);
    localStorage.setItem(HIGHLIGHT_KEY, settings.highlight);
  } catch {
    // Private mode or storage disabled: the theme still works for this session.
  }
}

export interface SketchPalette {
  under: string;
  full: string;
  conflict: string;
  selected: string;
  ink: string;
  muted: string;
  dim: string;
  grid: string;
  gridMajor: string;
  axis: string;
  layoutCopy: string;
  construction: string;
  dimension: string;
  reference: string;
  badge: string;
  halo: string;
  pointFill: string;
  snap: string;
  hover: string;
  marker: string;
  markerSoft: string;
  markerInk: string;
  danger: string;
}

export function sketchPalette(settings: ThemeSettings): SketchPalette {
  const marker = HIGHLIGHTERS[settings.highlight];
  if (settings.mode === "night") {
    return {
      under: "#dee0e2",
      full: "#f6f7f8",
      conflict: "#f6f7f8",
      selected: "#f6f7f8",
      ink: "#f6f7f8",
      muted: "#dee0e2",
      dim: "#bfc3c6",
      grid: "rgba(246, 247, 248, 0.06)",
      gridMajor: "rgba(246, 247, 248, 0.12)",
      axis: "rgba(246, 247, 248, 0.28)",
      layoutCopy: "#adc7c1",
      construction: "#bfc3c6",
      dimension: "#dee0e2",
      reference: "#bfc3c6",
      badge: "#bfc3c6",
      halo: "#151617",
      pointFill: "#151617",
      snap: "#dee0e2",
      hover: "#f6f7f8",
      marker: marker.night,
      markerSoft: marker.nightSoft,
      markerInk: marker.ink,
      danger: "#f6f7f8",
    };
  }
  return {
    under: "#313335",
    full: "#121314",
    conflict: "#121314",
    selected: "#121314",
    ink: "#121314",
    muted: "#313335",
    dim: "#47494b",
    grid: "rgba(18, 19, 20, 0.06)",
    gridMajor: "rgba(18, 19, 20, 0.12)",
    axis: "rgba(18, 19, 20, 0.28)",
    layoutCopy: "#49605e",
    construction: "#47494b",
    dimension: "#313335",
    reference: "#47494b",
    badge: "#47494b",
    halo: "#ffffff",
    pointFill: "#ffffff",
    snap: "#313335",
    hover: "#121314",
    marker: marker.day,
    markerSoft: marker.daySoft,
    markerInk: marker.ink,
    danger: "#121314",
  };
}

export function highlighterColor(
  highlight: Highlight,
  mode: ThemeMode,
): { color: string; soft: string } {
  const entry = HIGHLIGHTERS[highlight];
  return mode === "night"
    ? { color: entry.night, soft: entry.nightSoft }
    : { color: entry.day, soft: entry.daySoft };
}
