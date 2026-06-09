import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import { basename } from "path";
import { ProjectRecord } from "../../types/types";
import { config } from "../../utils/api";
import { unzipProject } from "../../core/zipper";
import { sym } from "../../utils/theme";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ReleaseCommandProps {
  nameArg?: string;
  pathArg?: string;
  cwd: string;
  onDone: (success: boolean, message: string) => void;
  onCancel: () => void;
}

type Phase =
  | "resolving"
  | "disambiguate"
  | "confirm"
  | "unzipping"
  | "done";

// ─── Component ────────────────────────────────────────────────────────────────

export function ReleaseCommand({
  nameArg,
  pathArg,
  cwd,
  onDone,
  onCancel,
}: ReleaseCommandProps) {
  const [phase, setPhase] = useState<Phase>("resolving");
  const [candidates, setCandidates] = useState<ProjectRecord[]>([]);
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [cursor, setCursor] = useState(0);
  const [progressLines, setProgressLines] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  // ── Resolving ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (phase !== "resolving") return;

    if (pathArg) {
      const p = config.getProjectByPath(pathArg);
      if (!p) {
        setError(`No stashed project found at ${pathArg}`);
        setPhase("done");
        return;
      }
      beginRelease(p);
      return;
    }

    if (nameArg) {
      const matches = config.getProjectsByName(nameArg);
      if (matches.length === 0) {
        // fuzzy fallback — show closest names
        const all = config.getProjects();
        const close = all.filter((p) =>
          p.name.toLowerCase().includes(nameArg.toLowerCase())
        );
        if (close.length === 0) {
          setError(`No project named "${nameArg}" found.\n\nTracked projects:\n${all.map((p) => `  ${p.name}  ${p.rootPath}`).join("\n")}`);
        } else {
          setError(
            `No exact match for "${nameArg}". Did you mean:\n${close.map((p) => `  ${p.name}  (${p.rootPath})`).join("\n")}`
          );
        }
        setPhase("done");
        return;
      }
      if (matches.length === 1) {
        beginRelease(matches[0]!);
        return;
      }
      // Same name, multiple paths — disambiguate
      setCandidates(matches);
      setPhase("disambiguate");
      return;
    }

    // No args — check if cwd is a tracked project
    const byPath = config.getProjectByPath(cwd);
    if (byPath) {
      beginRelease(byPath);
      return;
    }

    // Try matching cwd folder name
    const cwdName = basename(cwd);
    const byName = config.getProjectsByName(cwdName);
    if (byName.length === 1) {
      beginRelease(byName[0]!);
      return;
    }
    if (byName.length > 1) {
      setCandidates(byName);
      setPhase("disambiguate");
      return;
    }

    setError(`Could not detect a project here. Try: stash release <name>`);
    setPhase("done");
  }, [phase]);

  function beginRelease(p: ProjectRecord) {
    if (p.status === "active") {
      setError(`"${p.name}" is already active — nothing to release.`);
      setPhase("done");
      return;
    }
    setProject(p);
    setPhase("confirm");
  }

  async function startUnzip() {
    if (!project) return;
    setPhase("unzipping");
    const result = await unzipProject(project, (msg) => {
      setProgressLines((prev) => [...prev, msg]);
    });
    onDone(result.success, result.message);
    setPhase("done");
  }

  // ── Input ─────────────────────────────────────────────────────────────────

  useInput((input, key) => {
    if (key.escape || (key.ctrl && input === "c")) {
      onCancel();
      return;
    }

    if (phase === "disambiguate") {
      if (key.upArrow || input === "k") setCursor((c) => Math.max(0, c - 1));
      if (key.downArrow || input === "j") setCursor((c) => Math.min(candidates.length - 1, c + 1));
      if (key.return) beginRelease(candidates[cursor]!);
      return;
    }

    if (phase === "confirm") {
      if (input === "y" || key.return) { startUnzip(); return; }
      if (input === "n") { onCancel(); return; }
    }
  });

  // ── Render ────────────────────────────────────────────────────────────────

  if (error) {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Text color="red" bold>✖ </Text>
        {error.split("\n").map((line, i) => (
          <Text key={i} color={i === 0 ? "red" : "white"} dimColor={i > 0}>{line}</Text>
        ))}
      </Box>
    );
  }

  if (phase === "resolving") {
    return <Box paddingX={1}><Text dimColor>Resolving project...</Text></Box>;
  }

  if (phase === "disambiguate") {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Multiple projects named </Text>
          <Text bold color="white">"{nameArg ?? basename(cwd)}"</Text>
          <Text bold color="cyan"> — which one to release?</Text>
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
            <Text color={c.status === "zipped" ? "blue" : "cyan"} dimColor>
              {c.status === "zipped" ? "stashed" : "active"}
            </Text>
          </Box>
        ))}
        <Box marginTop={1}>
          <Text dimColor color="blue">↑↓ navigate    enter select    esc cancel</Text>
        </Box>
      </Box>
    );
  }

  if (phase === "confirm") {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Release </Text>
          <Text bold color="white">{project?.name}</Text>
          <Text color="cyan">?</Text>
        </Box>
        <Box marginLeft={2} flexDirection="column" marginBottom={1}>
          {project?.targets.map((t) => (
            <Text key={t.absolutePath} dimColor>
              {sym.arrow} {t.label}  →  {t.absolutePath}
            </Text>
          ))}
        </Box>
        <Text dimColor color="blue">y / enter  confirm    n / esc  cancel</Text>
      </Box>
    );
  }

  if (phase === "unzipping") {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Releasing {project?.name}...</Text>
        </Box>
        {progressLines.map((line, i) => (
          <Text key={i} dimColor>{line}</Text>
        ))}
      </Box>
    );
  }

  return null;
}
