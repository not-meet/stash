import { AppConfig, ProjectRecord } from "../types/types";
import { store } from "./storage";

export const config = {
  // ── Read ──────────────────────────────────────────────────────────────────

  get(): AppConfig {
    return store.store;
  },

  getZipStorePath(): string {
    return store.get("zipStorePath");
  },

  isInitialized(): boolean {
    const p = store.get("zipStorePath");
    return typeof p === "string" && p.length > 0;
  },

  // ── Write ─────────────────────────────────────────────────────────────────

  setZipStorePath(p: string): void {
    store.set("zipStorePath", p);
  },

  // ── Projects ──────────────────────────────────────────────────────────────

  getProjects(): ProjectRecord[] {
    return store.get("projects") ?? [];
  },

  getProjectById(id: string): ProjectRecord | undefined {
    return this.getProjects().find((p) => p.id === id);
  },

  /** Find by name — may return multiple if same name in different paths */
  getProjectsByName(name: string): ProjectRecord[] {
    const lower = name.toLowerCase();
    return this.getProjects().filter((p) => p.name.toLowerCase() === lower);
  },

  /** Find by root path — exact match */
  getProjectByPath(rootPath: string): ProjectRecord | undefined {
    return this.getProjects().find((p) => p.rootPath === rootPath);
  },

  upsertProject(project: ProjectRecord): void {
    const projects = this.getProjects();
    const idx = projects.findIndex((p) => p.id === project.id);
    if (idx >= 0) {
      projects[idx] = project;
    } else {
      projects.push(project);
    }
    store.set("projects", projects);
  },

  removeProject(id: string): void {
    const projects = this.getProjects().filter((p) => p.id !== id);
    store.set("projects", projects);
  },

  updateProjectStatus(
    id: string,
    status: ProjectRecord["status"],
    timestamps: { zippedAt?: string; unzippedAt?: string } = {}
  ): void {
    const projects = this.getProjects();
    const idx = projects.findIndex((p) => p.id === id);
    if (idx < 0) return;
    projects[idx] = {
      ...projects[idx]!,
      status,
      ...(timestamps.zippedAt ? { zippedAt: timestamps.zippedAt } : {}),
      ...(timestamps.unzippedAt ? { unzippedAt: timestamps.unzippedAt } : {}),
    };
    store.set("projects", projects);
  },

  // ── Nuke ──────────────────────────────────────────────────────────────────

  reset(): void {
    store.clear();
  },

  /** Where conf stores the JSON file (useful for debug) */
  configPath(): string {
    return store.path;
  },
};
