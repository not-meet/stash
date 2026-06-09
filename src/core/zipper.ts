import { existsSync, mkdirSync } from "fs";
import { remove } from "fs-extra";
import { join, basename, dirname } from "path";
import { execa } from "execa";
import type { OperationResult, ProjectRecord, } from "../types/types";
import { config } from "../utils/api";

// ─── Zip ──────────────────────────────────────────────────────────────────────

/**
 * Zip all targets for a project into a single .tar.gz in the zip store.
 * After successful compression, removes the original folders.
 */
export async function zipProject(
  project: ProjectRecord,
  onProgress?: (msg: string) => void
): Promise<OperationResult> {
  try {
    const storePath = config.getZipStorePath();
    ensureDir(storePath);

    // Each project gets its own sub-folder in the store
    const projectStoreDir = join(storePath, project.id);
    ensureDir(projectStoreDir);

    onProgress?.(`Compressing ${project.targets.length} target(s)...`);

    for (const target of project.targets) {
      if (!existsSync(target.absolutePath)) {
        onProgress?.(`  Skipping ${target.label} — not found on disk`);
        continue;
      }

      const archiveName = `${slugify(target.label)}.tar.gz`;
      const archivePath = join(projectStoreDir, archiveName);

      onProgress?.(`  Packing ${target.label}`);

      // tar -czf <output> -C <parent> <dirname>
      // This makes the archive portable — it stores relative paths
      await execa("tar", [
        "-czf",
        archivePath,
        "-C",
        dirname(target.absolutePath),
        basename(target.absolutePath),
      ]);

      onProgress?.(`  Removing original ${target.label}`);
      await remove(target.absolutePath);
    }

    // Update project record
    config.updateProjectStatus(project.id, "zipped", {
      zippedAt: new Date().toISOString(),
    });

    return { success: true, message: `${project.name} stashed successfully` };
  } catch (err) {
    return {
      success: false,
      message: "Zip failed",
      error: err instanceof Error ? err : new Error(String(err)),
    };
  }
}

// ─── Unzip ────────────────────────────────────────────────────────────────────

/**
 * Restore all targets for a project from the zip store back to original paths.
 */
export async function unzipProject(
  project: ProjectRecord,
  onProgress?: (msg: string) => void
): Promise<OperationResult> {
  try {
    const storePath = config.getZipStorePath();
    const projectStoreDir = join(storePath, project.id);

    if (!existsSync(projectStoreDir)) {
      return {
        success: false,
        message: `No stash found for ${project.name} at ${projectStoreDir}`,
      };
    }

    onProgress?.(`Restoring ${project.name}...`);

    for (const target of project.targets) {
      const archiveName = `${slugify(target.label)}.tar.gz`;
      const archivePath = join(projectStoreDir, archiveName);

      if (!existsSync(archivePath)) {
        onProgress?.(`  Skipping ${target.label} — no archive found`);
        continue;
      }

      onProgress?.(`  Extracting ${target.label}`);

      // Extract into parent dir so it restores the original folder name
      await execa("tar", [
        "-xzf",
        archivePath,
        "-C",
        dirname(target.absolutePath),
      ]);

      onProgress?.(`  Removing archive for ${target.label}`);
      await remove(archivePath);
    }

    // Clean up project store dir if empty
    try {
      const { readdirSync } = await import("fs");
      if (readdirSync(projectStoreDir).length === 0) {
        await remove(projectStoreDir);
      }
    } catch { }

    config.updateProjectStatus(project.id, "active", {
      unzippedAt: new Date().toISOString(),
    });

    return {
      success: true,
      message: `${project.name} restored successfully`,
    };
  } catch (err) {
    return {
      success: false,
      message: "Unzip failed",
      error: err instanceof Error ? err : new Error(String(err)),
    };
  }
}

// ─── Size Estimate ────────────────────────────────────────────────────────────

/** Get size of a directory in human-readable form using du */
export async function getDirSize(
  dirPath: string
): Promise<string> {
  if (!existsSync(dirPath)) return "0B";
  try {
    const { stdout } = await execa("du", ["-sh", dirPath]);
    return stdout.split("\t")[0] ?? "?";
  } catch {
    return "?";
  }
}

/** Get total size of all archives in a project's store dir */
export async function getStashedSize(project: ProjectRecord): Promise<string> {
  const storePath = config.getZipStorePath();
  const projectStoreDir = join(storePath, project.id);
  return getDirSize(projectStoreDir);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function ensureDir(p: string): void {
  if (!existsSync(p)) mkdirSync(p, { recursive: true });
}

function slugify(s: string): string {
  return s
    .replace(/\//g, "-")
    .replace(/[^a-zA-Z0-9-_]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}
