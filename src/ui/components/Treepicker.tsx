import React, { useState, useEffect, useCallback } from "react";
import { Box, Text, useInput, useApp } from "ink";
import { readdirSync, statSync, existsSync } from "fs";
import { join, dirname, basename } from "path";
import { homedir } from "os";
import { sym } from "../../utils/theme";

// ─── Types ────────────────────────────────────────────────────────────────────

interface TreeEntry {
  name: string;
  absolutePath: string;
  isDir: boolean;
  depth: number;
  isExpanded: boolean;
}

interface TreePickerProps {
  initialPath?: string;
  onSelect: (path: string) => void;
  onCancel: () => void;
  title?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function readDir(dirPath: string, depth: number): TreeEntry[] {
  if (!existsSync(dirPath)) return [];
  try {
    return readdirSync(dirPath)
      .filter((name) => !name.startsWith(".") || name === ".meteor") // show .meteor, hide other dotfiles
      .map((name) => {
        const abs = join(dirPath, name);
        let isDir = false;
        try {
          isDir = statSync(abs).isDirectory();
        } catch { }
        return { name, absolutePath: abs, isDir, depth, isExpanded: false };
      })
      .sort((a, b) => {
        // dirs first, then files
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  } catch {
    return [];
  }
}

function buildTree(
  rootEntries: TreeEntry[],
  expandedPaths: Set<string>
): TreeEntry[] {
  const result: TreeEntry[] = [];

  function walk(entries: TreeEntry[]) {
    for (const entry of entries) {
      result.push(entry);
      if (entry.isDir && expandedPaths.has(entry.absolutePath)) {
        const children = readDir(entry.absolutePath, entry.depth + 1);
        walk(children);
      }
    }
  }

  walk(rootEntries);
  return result;
}

// ─── Component ────────────────────────────────────────────────────────────────

const VISIBLE_ROWS = 12;

export function TreePicker({
  initialPath = homedir(),
  onSelect,
  onCancel,
  title = "Select a folder",
}: TreePickerProps) {
  const { exit } = useApp();

  const [currentRoot, setCurrentRoot] = useState(initialPath);
  const [rootEntries, setRootEntries] = useState<TreeEntry[]>(() =>
    readDir(initialPath, 0)
  );
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());
  const [cursor, setCursor] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);

  // Rebuild root entries when currentRoot changes
  useEffect(() => {
    setRootEntries(readDir(currentRoot, 0));
    setExpandedPaths(new Set());
    setCursor(0);
    setScrollOffset(0);
  }, [currentRoot]);

  const tree = buildTree(rootEntries, expandedPaths);
  const visibleTree = tree.slice(scrollOffset, scrollOffset + VISIBLE_ROWS);
  const currentEntry = tree[cursor];

  const moveCursor = useCallback(
    (delta: number) => {
      const next = Math.max(0, Math.min(tree.length - 1, cursor + delta));
      setCursor(next);
      // Scroll to keep cursor in view
      if (next < scrollOffset) setScrollOffset(next);
      if (next >= scrollOffset + VISIBLE_ROWS)
        setScrollOffset(next - VISIBLE_ROWS + 1);
    },
    [cursor, tree.length, scrollOffset]
  );

  useInput((input, key) => {
    if (key.escape || (key.ctrl && input === "c")) {
      onCancel();
      return;
    }

    if (key.upArrow || input === "k") {
      moveCursor(-1);
      return;
    }

    if (key.downArrow || input === "j") {
      moveCursor(1);
      return;
    }

    if (key.return) {
      if (!currentEntry) return;
      if (currentEntry.isDir) {
        // Enter = select this folder
        onSelect(currentEntry.absolutePath);
      }
      return;
    }

    if (input === " ") {
      // Space = expand/collapse dir
      if (!currentEntry?.isDir) return;
      const newExpanded = new Set(expandedPaths);
      if (newExpanded.has(currentEntry.absolutePath)) {
        newExpanded.delete(currentEntry.absolutePath);
      } else {
        newExpanded.add(currentEntry.absolutePath);
      }
      setExpandedPaths(newExpanded);
      return;
    }

    if (key.backspace || key.delete || input === "h") {
      // Go up to parent dir
      const parent = dirname(currentRoot);
      if (parent !== currentRoot) {
        setCurrentRoot(parent);
      }
      return;
    }

    if (input === "l" || key.rightArrow) {
      // Right = expand if dir, or go into it
      if (currentEntry?.isDir) {
        const newExpanded = new Set(expandedPaths);
        newExpanded.add(currentEntry.absolutePath);
        setExpandedPaths(newExpanded);
      }
      return;
    }

    if (input === "~") {
      setCurrentRoot(homedir());
      return;
    }
  });

  const indent = (depth: number) => "  ".repeat(depth);

  return (
    <Box flexDirection="column" paddingX={1}>
      {/* Header */}
      <Box marginBottom={1}>
        <Text bold color="cyan">
          {title}
        </Text>
      </Box>

      {/* Current root path */}
      <Box marginBottom={1}>
        <Text dimColor>  {currentRoot}</Text>
      </Box>

      {/* Tree */}
      <Box flexDirection="column" borderStyle="round" borderColor="cyan" paddingX={1}>
        {visibleTree.length === 0 && (
          <Text dimColor>  (empty directory)</Text>
        )}
        {visibleTree.map((entry, i) => {
          const absoluteIdx = i + scrollOffset;
          const isSelected = absoluteIdx === cursor;
          const icon = entry.isDir
            ? expandedPaths.has(entry.absolutePath)
              ? "▼ "
              : "▶ "
            : "  ";

          return (
            <Box key={entry.absolutePath}>
              <Text
                color={isSelected ? "cyan" : entry.isDir ? "white" : "gray"}
                bold={isSelected}
              >
                {isSelected ? `${sym.pointer} ` : "  "}
                {indent(entry.depth)}
                {icon}
                {entry.name}
                {entry.isDir ? "/" : ""}
              </Text>
            </Box>
          );
        })}
      </Box>

      {/* Scroll indicator */}
      {tree.length > VISIBLE_ROWS && (
        <Box marginTop={0}>
          <Text dimColor>
            {`  ${scrollOffset + 1}–${Math.min(scrollOffset + VISIBLE_ROWS, tree.length)} of ${tree.length}`}
          </Text>
        </Box>
      )}

      {/* Key hints */}
      <Box marginTop={1} gap={3}>
        <Text dimColor color="blue">↑↓ / jk  navigate</Text>
        <Text dimColor color="blue">space  expand</Text>
        <Text dimColor color="blue">backspace  parent</Text>
        <Text dimColor color="blue">enter  select</Text>
        <Text dimColor color="blue">~  home</Text>
        <Text dimColor color="red">esc  cancel</Text>
      </Box>
    </Box>
  );
}
