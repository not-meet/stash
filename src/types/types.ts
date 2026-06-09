// ─── Zip Modes ────────────────────────────────────────────────────────────────

export type ZipMode = "full" | "node_modules" | "builds" | "custom";

// ─── Project Target ────────────────────────────────────────────────────────────
// A single folder within a project that gets zipped

export interface ZipTarget {
  /** Absolute path to the folder (e.g. /home/meet/projects/rocket.chat/node_modules) */
  absolutePath: string;
  /** Human label shown in UI (e.g. "node_modules", ".next", ".meteor/local") */
  label: string;
  /** Category for grouping in UI */
  kind: "node_modules" | "build_cache" | "dist" | "custom";
}

// ─── Project Record ────────────────────────────────────────────────────────────
// Persisted entry for every project stash knows about

export interface ProjectRecord {
  /** Unique id — slugified name + short hash to avoid collisions */
  id: string;
  /** Display name (e.g. "rocket.chat") */
  name: string;
  /** Absolute path to project root */
  rootPath: string;
  /** What was selected to zip */
  zipMode: ZipMode;
  /** The exact folders that were / will be zipped */
  targets: ZipTarget[];
  /** Absolute path to the resulting .tar.gz file in the zip store */
  zipPath: string;
  /** ISO timestamp of last zip */
  zippedAt: string | null;
  /** ISO timestamp of last unzip */
  unzippedAt: string | null;
  /** Current state */
  status: "active" | "zipped" | "partial"; // partial = some targets zipped, some not
  /** Detected framework/toolchain */
  detectedStack: StackType[];
}

// ─── Stack Detection ───────────────────────────────────────────────────────────

export type StackType =
  | "nextjs"
  | "meteor"
  | "vite"
  | "turbo"
  | "remix"
  | "nuxt"
  | "astro"
  | "generic";

// ─── App Config ────────────────────────────────────────────────────────────────
// Persisted global config (written once, editable explicitly)

export interface AppConfig {
  /** Where all .tar.gz files live */
  zipStorePath: string;
  /** All tracked projects */
  projects: ProjectRecord[];
  /** Schema version for future migrations */
  version: number;
}

// ─── Detection Result ──────────────────────────────────────────────────────────

export interface DetectionResult {
  stack: StackType[];
  suggestedTargets: ZipTarget[];
}

// ─── Operation Result ─────────────────────────────────────────────────────────

export interface OperationResult {
  success: boolean;
  message: string;
  error?: Error;
}