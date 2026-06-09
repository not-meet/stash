import React, { useState, useCallback } from "react";
import { Box, Text, useInput } from "ink";
import { basename } from "path";
import { config } from "../../utils/api.js";
import { detectStack } from "../../core/detector.js";
import { makeProjectId } from "../../utils/storage.js";
import { TreePicker } from "./Treepicker.js";
import { sym } from "../../utils/theme.js";
import type { ZipTarget, ProjectRecord, DetectionResult } from "../../types/types.js";

// ─── Types ────────────────────────────────────────────────────────────────────

interface AddProjectProps {
  onDone: () => void;
  onCancel: () => void;
}

type Phase =
  | "pick_root"       // TreePicker to choose folder
  | "name_it"         // editable text input for project name
  | "confirm_targets" // toggle detected targets
  | "saving"          // brief saving state
  | "done";

// ─── Component ────────────────────────────────────────────────────────────────

export function AddProject({ onDone, onCancel }: AddProjectProps) {
  const [phase, setPhase] = useState<Phase>("pick_root");
  const [rootPath, setRootPath] = useState<string>("");
  const [projectName, setProjectName] = useState<string>("");
  const [detection, setDetection] = useState<DetectionResult | null>(null);
  const [selectedTargets, setSelectedTargets] = useState<Set<number>>(new Set());
  const [targetCursor, setTargetCursor] = useState(0);
  const [alreadyTracked, setAlreadyTracked] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // ── Phase: pick_root ──────────────────────────────────────────────────────

  function handleRootSelected(path: string) {
    setRootPath(path);

    // Check if already tracked
    const existing = config.getProjectByPath(path);
    if (existing) {
      setAlreadyTracked(true);
      setProjectName(existing.name);
    } else {
      setAlreadyTracked(false);
      setProjectName(basename(path));
    }

    setPhase("name_it");
  }

  // ── Phase: name_it ────────────────────────────────────────────────────────

  useInput((input, key) => {
    if (phase === "name_it") {
      if (key.escape) { onCancel(); return; }
      if (key.return) {
        if (!projectName.trim()) return;
        // Run detection and move to confirm_targets
        const det = detectStack(rootPath);
        setDetection(det);
        // Pre-select all targets
        setSelectedTargets(new Set(det.suggestedTargets.map((_, i) => i)));
        setTargetCursor(0);
        setPhase("confirm_targets");
        return;
      }
      if (key.backspace || key.delete) {
        setProjectName((n) => n.slice(0, -1));
        return;
      }
      if (input && !key.ctrl && !key.meta && input.length === 1) {
        setProjectName((n) => n + input);
      }
    }

    if (phase === "confirm_targets") {
      if (key.escape) { setPhase("name_it"); return; }
      if (key.upArrow || input === "k") {
        setTargetCursor((c) => Math.max(0, c - 1));
        return;
      }
      if (key.downArrow || input === "j") {
        setTargetCursor((c) =>
          Math.min((detection?.suggestedTargets.length ?? 1) - 1, c + 1)
        );
        return;
      }
      if (input === " ") {
        setSelectedTargets((prev) => {
          const next = new Set(prev);
          if (next.has(targetCursor)) {
            next.delete(targetCursor);
          } else {
            next.add(targetCursor);
          }
          return next;
        });
        return;
      }
      if (key.return) {
        handleSave();
        return;
      }
    }
  }, { isActive: phase === "name_it" || phase === "confirm_targets" });

  function handleSave() {
    if (!detection) return;
    setPhase("saving");

    const targets: ZipTarget[] = detection.suggestedTargets.filter((_, i) =>
      selectedTargets.has(i)
    );

    const id = makeProjectId(projectName.trim(), rootPath);

    const project: ProjectRecord = {
      id,
      name: projectName.trim(),
      rootPath,
      zipMode: "custom",
      targets,
      zipPath: "",
      zippedAt: null,
      unzippedAt: null,
      status: "active",
      detectedStack: detection.stack,
    };

    config.upsertProject(project);
    setPhase("done");
    // Small delay so user sees the success flash
    setTimeout(() => onDone(), 900);
  }

  // ── Render ────────────────────────────────────────────────────────────────

  if (phase === "pick_root") {
    return (
      <TreePicker
        title="Select project root folder"
        onSelect={handleRootSelected}
        onCancel={onCancel}
      />
    );
  }

  if (phase === "name_it") {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Name this project</Text>
          {alreadyTracked && (
            <Text color="blue" dimColor>  — already tracked, updating targets</Text>
          )}
        </Box>
        <Box marginBottom={1}>
          <Text dimColor color="blue">  {rootPath}</Text>
        </Box>
        <Box borderStyle="round" borderColor="cyan" paddingX={1} marginBottom={1}>
          <Text color="cyan" bold>❯ </Text>
          {projectName.length > 0 ? (
            <Text color="white">{projectName}</Text>
          ) : (
            <Text dimColor>project name...</Text>
          )}
          <Text color="cyan">█</Text>
        </Box>
        <Text dimColor color="blue">enter  continue    esc  cancel</Text>
      </Box>
    );
  }

  if (phase === "confirm_targets" && detection) {
    const targets = detection.suggestedTargets;
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Select targets to stash</Text>
          <Text dimColor>  — {detection.stack.join(", ")}</Text>
        </Box>
        <Box marginBottom={1}>
          <Text dimColor color="blue">  {rootPath}</Text>
        </Box>

        {targets.length === 0 ? (
          <Box marginLeft={2} marginBottom={1}>
            <Text color="blue" dimColor>No targets detected — project will be tracked with no targets.</Text>
          </Box>
        ) : (
          <Box flexDirection="column" marginBottom={1}>
            {targets.map((t, i) => {
              const isSelected = selectedTargets.has(i);
              const isCursor = i === targetCursor;
              return (
                <Box key={t.absolutePath} gap={2} marginLeft={1}>
                  <Text color={isCursor ? "cyan" : "white"} bold={isCursor}>
                    {isCursor ? `${sym.pointer} ` : "  "}
                    {isSelected ? "[✓]" : "[ ]"}
                  </Text>
                  <Text color={isSelected ? "cyan" : "white"} dimColor={!isSelected}>
                    {t.label}
                  </Text>
                </Box>
              );
            })}
          </Box>
        )}

        <Box marginTop={1} gap={3}>
          <Text dimColor color="blue">↑↓ / jk  navigate</Text>
          <Text dimColor color="blue">space  toggle</Text>
          <Text dimColor color="cyan">enter  save</Text>
          <Text dimColor color="red">esc  back</Text>
        </Box>
      </Box>
    );
  }

  if (phase === "saving" || phase === "done") {
    return (
      <Box paddingX={1} paddingY={1}>
        <Text bold color={phase === "done" ? "cyan" : "blue"}>
          {phase === "done"
            ? `✔  ${projectName} added`
            : `  Saving ${projectName}…`}
        </Text>
      </Box>
    );
  }

  return null;
}