import React, { useState, useEffect } from "react";
import { Box, Text, useInput, useApp } from "ink";
import { basename } from "path";
import { existsSync } from "fs";
import { ProjectRecord, ZipMode, ZipTarget } from "../../types/types";
import { config } from "../../utils/api";
import { makeProjectId } from "../../utils/storage";
import { detectStack } from "../../core/detector";
import { zipProject } from "../../core/zipper";
import { sym } from "../../utils/theme";

// ─── Types ────────────────────────────────────────────────────────────────────

interface LockCommandProps {
  /** Name passed via CLI arg e.g. `stash lock rocket.chat` */
  nameArg?: string;
  /** Path override e.g. `stash lock --path /home/meet/projects/rocket.chat` */
  pathArg?: string;
  /** Current working dir — used for auto-detect */
  cwd: string;
  onDone: (success: boolean, message: string) => void;
  onCancel: () => void;
}

type Phase =
  | "resolving"        // figuring out which project
  | "disambiguate"     // multiple projects share the same name — pick one
  | "confirm_mode"     // ask: full / node_modules / builds / custom
  | "confirm_targets"  // show detected targets, let user toggle
  | "zipping"          // in progress
  | "done";

// ─── Main Component ───────────────────────────────────────────────────────────

export function LockCommand({
  nameArg,
  pathArg,
  cwd,
  onDone,
  onCancel,
}: LockCommandProps) {
  const [phase, setPhase] = useState<Phase>("resolving");
  const [candidates, setCandidates] = useState<ProjectRecord[]>([]);
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [zipMode, setZipMode] = useState<ZipMode>("node_modules");
  const [targets, setTargets] = useState<ZipTarget[]>([]);
  const [toggledTargets, setToggledTargets] = useState<Set<string>>(new Set());
  const [cursor, setCursor] = useState(0);
  const [progressLines, setProgressLines] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  // ── Phase: Resolving ──────────────────────────────────────────────────────

  useEffect(() => {
    if (phase !== "resolving") return;

    // 1. Path arg is most specific
    if (pathArg) {
      const existing = config.getProjectByPath(pathArg);
      if (existing) {
        beginLock(existing);
      } else {
        // new project at that path
        registerAndBegin(pathArg);
      }
      return;
    }

    // 2. Name arg — look up in storage
    if (nameArg) {
      const matches = config.getProjectsByName(nameArg);
      if (matches.length === 0) {
        // Try to find in cwd / parent of cwd by folder name
        const cwdMatch = tryMatchCwd(nameArg, cwd);
        if (cwdMatch) {
          registerAndBegin(cwdMatch);
        } else {
          setError(
            `No project named "${nameArg}" found.\nAre you in the right directory? Try: stash lock --path <path>`
          );
          setPhase("done");
        }
      } else if (matches.length === 1) {
        beginLock(matches[0]!);
      } else {
        // Multiple projects with same name — disambiguate
        setCandidates(matches);
        setPhase("disambiguate");
      }
      return;
    }

    // 3. No args — try cwd heuristic
    const cwdProject = config.getProjectByPath(cwd);
    if (cwdProject) {
      beginLock(cwdProject);
      return;
    }

    // check if cwd itself looks like a project (has package.json)
    if (existsSync(`${cwd}/package.json`) || existsSync(`${cwd}/.meteor`)) {
      registerAndBegin(cwd);
      return;
    }

    // check parent dir
    const parentProject = config.getProjectByPath(require("path").dirname(cwd));
    if (parentProject) {
      beginLock(parentProject);
      return;
    }

    setError("Could not detect a project here. Try: stash lock <name> or stash lock --path <path>");
    setPhase("done");
  }, [phase]);

  function tryMatchCwd(name: string, cwd: string): string | null {
    const { dirname, basename } = require("path") as typeof import("path");
    if (basename(cwd).toLowerCase() === name.toLowerCase()) return cwd;
    const parent = dirname(cwd);
    if (basename(parent).toLowerCase() === name.toLowerCase()) return parent;
    return null;
  }

  function registerAndBegin(rootPath: string) {
    const name = basename(rootPath);
    const id = makeProjectId(name, rootPath);
    const existing = config.getProjectById(id);
    if (existing) {
      beginLock(existing);
      return;
    }
    const detection = detectStack(rootPath);
    const newProject: ProjectRecord = {
      id,
      name,
      rootPath,
      zipMode: "node_modules",
      targets: detection.suggestedTargets,
      zipPath: "",
      zippedAt: null,
      unzippedAt: null,
      status: "active",
      detectedStack: detection.stack,
    };
    config.upsertProject(newProject);
    beginLock(newProject);
  }

  function beginLock(p: ProjectRecord) {
    if (p.status === "zipped") {
      setError(`"${p.name}" is already stashed. Run: stash release ${p.name}`);
      setPhase("done");
      return;
    }
    setProject(p);
    // re-detect targets fresh (files may have been added/removed)
    const detection = detectStack(p.rootPath);
    setTargets(detection.suggestedTargets);
    setToggledTargets(new Set(detection.suggestedTargets.map((t) => t.absolutePath)));
    setPhase("confirm_mode");
  }

  // ── Phase: Zipping ────────────────────────────────────────────────────────

  async function startZip() {
    if (!project) return;
    setPhase("zipping");

    const selectedTargets = targets.filter((t) =>
      toggledTargets.has(t.absolutePath)
    );

    const updatedProject: ProjectRecord = {
      ...project,
      zipMode,
      targets: selectedTargets,
    };
    config.upsertProject(updatedProject);

    const result = await zipProject(updatedProject, (msg) => {
      setProgressLines((prev) => [...prev, msg]);
    });

    if (result.success) {
      onDone(true, result.message);
    } else {
      setError(result.error?.message ?? result.message);
    }
    setPhase("done");
  }

  // ── Input Handling ────────────────────────────────────────────────────────

  useInput((input, key) => {
    if (key.escape || (key.ctrl && input === "c")) {
      onCancel();
      return;
    }

    if (phase === "disambiguate") {
      if (key.upArrow || input === "k") setCursor((c) => Math.max(0, c - 1));
      if (key.downArrow || input === "j") setCursor((c) => Math.min(candidates.length - 1, c + 1));
      if (key.return) {
        beginLock(candidates[cursor]!);
      }
      return;
    }

    if (phase === "confirm_mode") {
      const modes: ZipMode[] = ["node_modules", "builds", "full", "custom"];
      if (key.upArrow || input === "k") setCursor((c) => Math.max(0, c - 1));
      if (key.downArrow || input === "j") setCursor((c) => Math.min(modes.length - 1, c + 1));
      if (key.return) {
        setZipMode(modes[cursor]!);
        if (modes[cursor] === "custom") {
          // go to target picker
          setPhase("confirm_targets");
        } else {
          // auto-filter targets by mode and go straight to confirm
          filterTargetsByMode(modes[cursor]!);
          setPhase("confirm_targets");
        }
        setCursor(0);
      }
      return;
    }

    if (phase === "confirm_targets") {
      if (key.upArrow || input === "k") setCursor((c) => Math.max(0, c - 1));
      if (key.downArrow || input === "j") setCursor((c) => Math.min(targets.length - 1, c + 1));
      if (input === " ") {
        // toggle target
        const t = targets[cursor];
        if (!t) return;
        setToggledTargets((prev) => {
          const next = new Set(prev);
          next.has(t.absolutePath) ? next.delete(t.absolutePath) : next.add(t.absolutePath);
          return next;
        });
      }
      if (key.return) {
        startZip();
      }
      return;
    }
  });

  function filterTargetsByMode(mode: ZipMode) {
    if (mode === "node_modules") {
      setToggledTargets(
        new Set(
          targets.filter((t) => t.kind === "node_modules").map((t) => t.absolutePath)
        )
      );
    } else if (mode === "builds") {
      setToggledTargets(
        new Set(
          targets.filter((t) => t.kind !== "node_modules").map((t) => t.absolutePath)
        )
      );
    } else if (mode === "full") {
      setToggledTargets(new Set(targets.map((t) => t.absolutePath)));
    }
    // custom: leave as-is
  }

  // ── Render ────────────────────────────────────────────────────────────────

  if (error) {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Text color="red" bold>✖ {error}</Text>
      </Box>
    );
  }

  if (phase === "resolving") {
    return (
      <Box paddingX={1}>
        <Text dimColor>Detecting project...</Text>
      </Box>
    );
  }

  if (phase === "disambiguate") {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Multiple projects named </Text>
          <Text bold color="white">"{nameArg}"</Text>
          <Text bold color="cyan"> — pick one:</Text>
        </Box>
        {candidates.map((c, i) => (
          <Box key={c.id} gap={2}>
            <Text color={i === cursor ? "cyan" : "white"} bold={i === cursor}>
              {i === cursor ? `${sym.pointer} ` : "  "}
              {c.name}
            </Text>
            <Text dimColor color={i === cursor ? "blue" : undefined}>
              {c.rootPath}
            </Text>
          </Box>
        ))}
        <Box marginTop={1}>
          <Text dimColor color="blue">↑↓ navigate    enter select    esc cancel</Text>
        </Box>
      </Box>
    );
  }

  if (phase === "confirm_mode") {
    const modes: Array<{ key: ZipMode; label: string; desc: string }> = [
      { key: "node_modules", label: "node_modules only", desc: "fastest — just node_modules/" },
      { key: "builds", label: "build cache only", desc: ".next, .meteor/local, dist/, etc." },
      { key: "full", label: "everything", desc: "node_modules + all build caches" },
      { key: "custom", label: "custom", desc: "pick exactly what to zip" },
    ];
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Lock </Text>
          <Text bold color="white">{project?.name}</Text>
          <Text bold color="cyan"> — what to stash?</Text>
        </Box>
        {modes.map((m, i) => (
          <Box key={m.key} gap={2}>
            <Text color={i === cursor ? "cyan" : "white"} bold={i === cursor}>
              {i === cursor ? `${sym.pointer} ` : "  "}
              {m.label}
            </Text>
            <Text dimColor>{m.desc}</Text>
          </Box>
        ))}
        <Box marginTop={1}>
          <Text dimColor color="blue">↑↓ navigate    enter select    esc cancel</Text>
        </Box>
      </Box>
    );
  }

  if (phase === "confirm_targets") {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Targets for </Text>
          <Text bold color="white">{project?.name}</Text>
          <Text dimColor>  (space to toggle, enter to confirm)</Text>
        </Box>
        {targets.length === 0 && (
          <Box marginLeft={2}>
            <Text color="red">No targets found — nothing to zip.</Text>
          </Box>
        )}
        {targets.map((t, i) => {
          const isSelected = i === cursor;
          const isToggled = toggledTargets.has(t.absolutePath);
          return (
            <Box key={t.absolutePath} gap={2}>
              <Text color={isSelected ? "cyan" : "white"} bold={isSelected}>
                {isSelected ? `${sym.pointer} ` : "  "}
                {isToggled ? "◉" : "○"}  {t.label}
              </Text>
              <Text dimColor color="blue">{t.kind}</Text>
            </Box>
          );
        })}
        {toggledTargets.size > 0 && (
          <Box marginTop={1}>
            <Text dimColor color="cyan">
              {toggledTargets.size} target(s) selected — enter to zip
            </Text>
          </Box>
        )}
        <Box marginTop={1}>
          <Text dimColor color="blue">↑↓ navigate    space toggle    enter confirm    esc cancel</Text>
        </Box>
      </Box>
    );
  }

  if (phase === "zipping") {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Locking {project?.name}...</Text>
        </Box>
        {progressLines.map((line, i) => (
          <Text key={i} dimColor>{line}</Text>
        ))}
      </Box>
    );
  }

  return null;
}
