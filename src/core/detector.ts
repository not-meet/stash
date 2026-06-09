import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { DetectionResult, StackType, ZipTarget } from "../types/types";

// ─── Package JSON Shape ────────────────────────────────────────────────────────

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
  workspaces?: string[] | { packages: string[] };
}

// ─── Stack Rules ──────────────────────────────────────────────────────────────
// Each rule: what to look for → what stack it means → what build dirs to suggest

interface StackRule {
  type: StackType;
  detect: (pkg: PackageJson, root: string) => boolean;
  buildTargets: (root: string) => ZipTarget[];
}

const STACK_RULES: StackRule[] = [
  {
    type: "meteor",
    detect: (_, root) => existsSync(join(root, ".meteor")),
    buildTargets: (root) => [
      {
        absolutePath: join(root, ".meteor", "local"),
        label: ".meteor/local (build cache)",
        kind: "build_cache",
      },
    ],
  },
  {
    type: "nextjs",
    detect: (pkg) => hasDep(pkg, "next"),
    buildTargets: (root) =>
      existsSync(join(root, ".next"))
        ? [
          {
            absolutePath: join(root, ".next"),
            label: ".next/ (Next.js build cache)",
            kind: "build_cache",
          },
        ]
        : [],
  },
  {
    type: "turbo",
    detect: (pkg) => hasDep(pkg, "turbo") || existsSync("turbo.json"),
    buildTargets: (root) => {
      const targets: ZipTarget[] = [];
      if (existsSync(join(root, ".turbo"))) {
        targets.push({
          absolutePath: join(root, ".turbo"),
          label: ".turbo/ (Turborepo cache)",
          kind: "build_cache",
        });
      }
      // monorepo: also surface any .next / dist in packages/*
      const pkgDirs = findMonorepoPackageDirs(root);
      for (const dir of pkgDirs) {
        const next = join(dir, ".next");
        const dist = join(dir, "dist");
        if (existsSync(next))
          targets.push({
            absolutePath: next,
            label: `.next in ${relPath(root, dir)}`,
            kind: "build_cache",
          });
        if (existsSync(dist))
          targets.push({
            absolutePath: dist,
            label: `dist/ in ${relPath(root, dir)}`,
            kind: "dist",
          });
      }
      return targets;
    },
  },
  {
    type: "vite",
    detect: (pkg) => hasDep(pkg, "vite"),
    buildTargets: (root) =>
      existsSync(join(root, "dist"))
        ? [
          {
            absolutePath: join(root, "dist"),
            label: "dist/ (Vite build output)",
            kind: "dist",
          },
        ]
        : [],
  },
  {
    type: "remix",
    detect: (pkg) => hasDep(pkg, "@remix-run/react") || hasDep(pkg, "remix"),
    buildTargets: (root) => {
      const targets: ZipTarget[] = [];
      for (const dir of ["build", "public/build"]) {
        if (existsSync(join(root, dir))) {
          targets.push({
            absolutePath: join(root, dir),
            label: `${dir}/ (Remix build)`,
            kind: "dist",
          });
        }
      }
      return targets;
    },
  },
  {
    type: "nuxt",
    detect: (pkg) => hasDep(pkg, "nuxt"),
    buildTargets: (root) => {
      const targets: ZipTarget[] = [];
      for (const dir of [".nuxt", ".output"]) {
        if (existsSync(join(root, dir))) {
          targets.push({
            absolutePath: join(root, dir),
            label: `${dir}/ (Nuxt cache)`,
            kind: "build_cache",
          });
        }
      }
      return targets;
    },
  },
  {
    type: "astro",
    detect: (pkg) => hasDep(pkg, "astro"),
    buildTargets: (root) => {
      const targets: ZipTarget[] = [];
      for (const dir of [".astro", "dist"]) {
        if (existsSync(join(root, dir))) {
          targets.push({
            absolutePath: join(root, dir),
            label: `${dir}/ (Astro build)`,
            kind: "build_cache",
          });
        }
      }
      return targets;
    },
  },
];

// ─── Main Detection ───────────────────────────────────────────────────────────

export function detectStack(rootPath: string): DetectionResult {
  const pkg = readPackageJson(rootPath);
  const detectedStacks: StackType[] = [];
  const buildTargets: ZipTarget[] = [];

  if (!pkg) {
    return { stack: ["generic"], suggestedTargets: genericTargets(rootPath) };
  }

  for (const rule of STACK_RULES) {
    if (rule.detect(pkg, rootPath)) {
      detectedStacks.push(rule.type);
      buildTargets.push(...rule.buildTargets(rootPath));
    }
  }

  if (detectedStacks.length === 0) {
    detectedStacks.push("generic");
    buildTargets.push(...genericTargets(rootPath));
  }

  // node_modules is always a candidate if it exists
  const nmPath = join(rootPath, "node_modules");
  const nodeModulesTarget: ZipTarget[] = existsSync(nmPath)
    ? [{ absolutePath: nmPath, label: "node_modules/", kind: "node_modules" }]
    : [];

  return {
    stack: detectedStacks,
    // node_modules first, then build targets, deduped by path
    suggestedTargets: dedupeByPath([...nodeModulesTarget, ...buildTargets]),
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function hasDep(pkg: PackageJson, name: string): boolean {
  return (
    name in (pkg.dependencies ?? {}) || name in (pkg.devDependencies ?? {})
  );
}

function readPackageJson(root: string): PackageJson | null {
  const p = join(root, "package.json");
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf-8")) as PackageJson;
  } catch {
    return null;
  }
}

function genericTargets(root: string): ZipTarget[] {
  return (["dist", "build", "out"] as const)
    .filter((d) => existsSync(join(root, d)))
    .map((d) => ({
      absolutePath: join(root, d),
      label: `${d}/`,
      kind: "dist" as const,
    }));
}

function findMonorepoPackageDirs(root: string): string[] {
  // simple: look for packages/* and apps/* directories
  const dirs: string[] = [];
  for (const scope of ["packages", "apps"]) {
    const base = join(root, scope);
    if (!existsSync(base)) continue;
    try {
      const { readdirSync, statSync } = require("fs");
      // sync version
      const { readdirSync: rd, statSync: st } = {
        readdirSync: (p: string) => {
          const { readdirSync } = require("fs");
          return readdirSync(p) as string[];
        },
        statSync: (p: string) => {
          const { statSync } = require("fs");
          return statSync(p);
        },
      };
      // just use the sync fs directly
    } catch { }
    // Simpler approach without dynamic import confusion:
    try {
      const fs = require("fs");  
      const entries = fs.readdirSync(base);
      for (const entry of entries) {
        const full = join(base, entry);
        if (fs.statSync(full).isDirectory()) dirs.push(full);
      }
    } catch { }
  }
  return dirs;
}

function relPath(root: string, full: string): string {
  return full.replace(root + "/", "");
}

function dedupeByPath(targets: ZipTarget[]): ZipTarget[] {
  const seen = new Set<string>();
  return targets.filter((t) => {
    if (seen.has(t.absolutePath)) return false;
    seen.add(t.absolutePath);
    return true;
  });
}
