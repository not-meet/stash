import Conf from "conf";
import { createHash } from "crypto";
import { AppConfig } from "../types/types";

// ─── Schema Version ────────────────────────────────────────────────────────────

const SCHEMA_VERSION = 1;

// ─── Default Config ────────────────────────────────────────────────────────────

const DEFAULT_CONFIG: AppConfig = {
  zipStorePath: "",
  projects: [],
  version: SCHEMA_VERSION,
};

// ─── Conf Instance ─────────────────────────────────────────────────────────────

export const store = new Conf<AppConfig>({
  projectName: "stash",
  projectVersion: "0.1.0",
  defaults: DEFAULT_CONFIG,
  // Runs once when schema version changes — migrate here later
  migrations: {},
});

// ─── ID Generation ─────────────────────────────────────────────────────────────

/** Stable ID: slug of name + 6-char hash of root path */
export function makeProjectId(name: string, rootPath: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]/g, "-");
  const hash = createHash("sha1").update(rootPath).digest("hex").slice(0, 6);
  return `${slug}-${hash}`;
}
