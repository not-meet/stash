#!/usr/bin/env node

import React from "react";
import { render } from "ink";
import pc from "picocolors";
import { App } from "./ui/App.js";
import type { CliArgs } from "./ui/App.js";
import { config } from "./utils/api.js";
import type { ProjectRecord } from "./types/types.js";

// ─── Arg Parser ───────────────────────────────────────────────────────────────

function parseArgs(argv: string[]): CliArgs {
  const args = argv.slice(2);
  const cwd = process.cwd();

  if (args.length === 0) {
    return { cwd };
  }

  const cmd = args[0] as CliArgs["command"];

  if (!["lock", "release", "init", "list"].includes(cmd ?? "")) {
    return { cwd };
  }

  let name: string | undefined;
  let path: string | undefined;

  for (let i = 1; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--name" || arg === "-n") {
      name = args[++i];
    } else if (arg === "--path" || arg === "-p") {
      path = args[++i];
    } else if (!arg.startsWith("--")) {
      name = arg;
    }
  }

  return { command: cmd, name, path, cwd };
}

// ─── stash list ───────────────────────────────────────────────────────────────
// Handled before Ink render so it works as a plain stdout command.

function runList(argv: string[]): boolean {
  const rawArgs = argv.slice(2);
  if (rawArgs[0] !== "list") return false;

  const isJson = rawArgs.includes("--json");
  const projects: ProjectRecord[] = config.getProjects();

  if (isJson) {
    process.stdout.write(JSON.stringify(projects, null, 2) + "\n");
    return true;
  }

  if (projects.length === 0) {
    process.stdout.write(
      pc.blue("No projects tracked yet.") +
      " Run " + pc.cyan("stash add") + " or press " + pc.cyan("a") + " in the dashboard.\n"
    );
    return true;
  }

  // Column widths
  const maxName   = Math.max(4, ...projects.map((p) => p.name.length));
  const maxStatus = 7; // "stashed"
  const maxSize   = 7; // "~420MB"
  const maxStack  = Math.max(5, ...projects.map((p) => p.detectedStack.join(", ").length));

  const pad = (s: string, n: number) => s.padEnd(n);

  for (const p of projects) {
    const isStashed = p.status === "zipped";
    const icon   = isStashed ? pc.blue("◉") : pc.cyan("●");
    const name   = isStashed ? pc.blue(pad(p.name, maxName)) : pc.cyan(pad(p.name, maxName));
    const status = pad(isStashed ? "stashed" : "active", maxStatus);
    const size   = pad("~?", maxSize);          // size would need async du — show placeholder
    const stack  = pc.dim(pad(p.detectedStack.join(", "), maxStack));
    const path   = pc.dim(p.rootPath);

    process.stdout.write(`${icon} ${name}  ${status}  ${size}  ${stack}  ${path}\n`);
  }

  return true;
}

// ─── Boot ─────────────────────────────────────────────────────────────────────

// Handle `stash list` before launching Ink — pure stdout, no TUI
if (runList(process.argv)) {
  process.exit(0);
}

const args = parseArgs(process.argv);

const { waitUntilExit } = render(
  React.createElement(App, { args }),
  { exitOnCtrlC: true }
);

await waitUntilExit();
process.exit(0);