import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import { homedir } from "os";
import { join } from "path";
import { mkdirSync, existsSync } from "fs";
import { config } from "../utils/api.js";
import { TreePicker } from "./components/Treepicker.js";

// ─── Types ────────────────────────────────────────────────────────────────────

interface InitFlowProps {
  onDone: () => void;
  onCancel: () => void;
  /** Re-configure mode — skip welcome, just go to picker */
  reconfigure?: boolean;
}

type Phase = "welcome" | "picking" | "confirming" | "done";

// ─── Component ────────────────────────────────────────────────────────────────

export function InitFlow({ onDone, onCancel, reconfigure = false }: InitFlowProps) {
  const defaultPath = join(homedir(), ".stash");
  const [phase, setPhase] = useState<Phase>(reconfigure ? "picking" : "welcome");
  // chosenPath is only set before transitioning to "confirming", so it is
  // guaranteed non-null whenever phase === "confirming".
  const [chosenPath, setChosenPath] = useState<string | null>(null);

  useInput((input, key) => {
    if (phase === "welcome") {
      if (key.escape || (key.ctrl && input === "c")) { onCancel(); return; }
      if (input === "y" || key.return) { setPhase("picking"); return; }
      if (input === "d") {
        // Use default ~/.stash — set state and transition atomically by
        // wrapping both in the same event handler tick. React batches these.
        setChosenPath(defaultPath);
        setPhase("confirming");
        return;
      }
    }

    if (phase === "confirming") {
      if (key.escape || input === "n") { setPhase("picking"); return; }
      if (input === "y" || key.return) {
        applyChoice();
      }
    }
  });

  function applyChoice() {
    // Guard: chosenPath must be set before we arrive here
    if (!chosenPath) {
      // Should never happen, but recover gracefully
      setPhase("picking");
      return;
    }
    if (!existsSync(chosenPath)) {
      mkdirSync(chosenPath, { recursive: true });
    }
    config.setZipStorePath(chosenPath);
    setPhase("done");
    onDone();
  }

  // ── Render ────────────────────────────────────────────────────────────────

  if (phase === "welcome") {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Welcome to stash</Text>
        </Box>
        <Box marginBottom={1} flexDirection="column">
          <Text>First, choose where to store your compressed archives.</Text>
          <Text dimColor>This is a folder on your disk — all .tar.gz files live here.</Text>
        </Box>
        <Box gap={4}>
          <Text color="cyan">d</Text>
          <Text>Use default </Text>
          <Text dimColor color="blue">{defaultPath}</Text>
        </Box>
        <Box gap={4} marginBottom={1}>
          <Text color="cyan">y</Text>
          <Text>Pick a custom folder</Text>
        </Box>
        <Text dimColor color="blue">esc  cancel</Text>
      </Box>
    );
  }

  if (phase === "picking") {
    return (
      <TreePicker
        title="Pick your stash store folder  (enter to select)"
        initialPath={homedir()}
        onSelect={(p) => {
          // Set chosenPath and transition in the same render cycle.
          // React batches setState calls in event handlers, so the confirming
          // phase will always read the updated chosenPath value.
          setChosenPath(p);
          setPhase("confirming");
        }}
        onCancel={onCancel}
      />
    );
  }

  if (phase === "confirming") {
    // Defensive fallback — should never be null here, but handle it gracefully
    if (!chosenPath) {
      return (
        <Box paddingX={1}>
          <Text color="red">Error: no path selected. Press esc to go back.</Text>
        </Box>
      );
    }

    return (
      <Box flexDirection="column" paddingX={1}>
        <Box marginBottom={1}>
          <Text bold color="cyan">Use this folder as your stash store?</Text>
        </Box>
        <Box marginLeft={2} marginBottom={1}>
          <Text color="white">{chosenPath}</Text>
        </Box>
        {!existsSync(chosenPath) && (
          <Box marginLeft={2} marginBottom={1}>
            <Text dimColor color="blue">(will be created)</Text>
          </Box>
        )}
        <Text dimColor color="blue">y / enter  confirm    n / esc  pick again</Text>
      </Box>
    );
  }

  return null;
}