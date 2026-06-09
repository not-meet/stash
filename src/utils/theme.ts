import pc from "picocolors";

// ─── Raw Palette ───────────────────────────────────────────────────────────────
// Everything in the UI pulls from here. Change once, changes everywhere.

export const theme = {
  // Primary actions, highlights, pointers
  cyan: pc.cyan,
  cyanBold: (s: string) => pc.bold(pc.cyan(s)),
  cyanDim: (s: string) => pc.dim(pc.cyan(s)),

  // Secondary, headers, labels
  blue: pc.blue,
  blueBold: (s: string) => pc.bold(pc.blue(s)),
  blueDim: (s: string) => pc.dim(pc.blue(s)),

  // Errors, warnings, destructive actions
  red: pc.red,
  redBold: (s: string) => pc.bold(pc.red(s)),
  redDim: (s: string) => pc.dim(pc.red(s)),

  // Success states
  green: pc.green,
  greenBold: (s: string) => pc.bold(pc.green(s)),

  // Neutral text
  dim: pc.dim,
  bold: pc.bold,
  white: pc.white,
  gray: (s: string) => pc.dim(pc.white(s)),

  // Semantic aliases
  pointer: (s: string) => pc.bold(pc.cyan(s)),   // ❯ cursor
  selected: (s: string) => pc.bold(pc.cyan(s)),  // highlighted item
  unselected: pc.white,                           // normal item
  label: (s: string) => pc.dim(pc.blue(s)),      // key hints
  error: (s: string) => pc.bold(pc.red(s)),
  success: (s: string) => pc.bold(pc.green(s)),
  muted: pc.dim,
  accent: pc.cyan,
} as const;

// ─── Status Badges ────────────────────────────────────────────────────────────

export const badge = {
  zipped: () => pc.bold(pc.blue(" STASHED ")),
  active: () => pc.bold(pc.cyan(" ACTIVE  ")),
  partial: () => pc.bold(pc.yellow(" PARTIAL ")),
} as const;

// ─── ASCII Banner ─────────────────────────────────────────────────────────────

export function banner(): string {
  return [
    pc.bold(pc.cyan("  ███████╗████████╗ █████╗ ███████╗██╗  ██╗")),
    pc.bold(pc.cyan("  ██╔════╝╚══██╔══╝██╔══██╗██╔════╝██║  ██║")),
    pc.bold(pc.blue("  ███████╗   ██║   ███████║███████╗███████║")),
    pc.bold(pc.blue("  ╚════██║   ██║   ██╔══██║╚════██║██╔══██║")),
    pc.bold(pc.cyan("  ███████║   ██║   ██║  ██║███████║██║  ██║")),
    pc.bold(pc.cyan("  ╚══════╝   ╚═╝   ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝")),
    pc.dim("  zip heavy folders. restore in one command."),
  ].join("\n");
}

// ─── UI Symbols ───────────────────────────────────────────────────────────────

export const sym = {
  pointer: "❯",
  check: "✔",
  cross: "✖",
  dot: "·",
  arrow: "→",
  folder: "󰉋 ", // nerd font folder, falls back gracefully
  zip: "󰛫 ",
  spinner: ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"],
} as const;
