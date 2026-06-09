import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import Fuse, { type IFuseOptions} from "fuse.js";
import type { ProjectRecord } from "../../types/types";
import { sym } from "../../utils/theme";

// ─── Types ────────────────────────────────────────────────────────────────────

interface FuzzyPickerProps {
  projects: ProjectRecord[];
  placeholder?: string;
  /** Called with the chosen project */
  onSelect: (project: ProjectRecord) => void;
  onCancel: () => void;
  /** Optional filter — e.g. only show "zipped" or "active" */
  filterStatus?: ProjectRecord["status"];
}

// ─── Fuse config ─────────────────────────────────────────────────────────────

const FUSE_OPTIONS: IFuseOptions<ProjectRecord> = {
  keys: [
    { name: "name", weight: 0.7 },
    { name: "rootPath", weight: 0.3 },
  ],
  threshold: 0.4,       // looser = more forgiving typos
  includeScore: true,
  includeMatches: true,
  minMatchCharLength: 1,
};

// ─── Highlight matched chars ──────────────────────────────────────────────────

function highlightMatch(
  text: string,
  indices: readonly [number, number][] | undefined,
  isSelected: boolean
): React.ReactNode {
  if (!indices || indices.length === 0) {
    return (
      <Text color={isSelected ? "cyan" : "white"} bold={isSelected}>
        {text}
      </Text>
    );
  }

  const chars: React.ReactNode[] = [];
  let last = 0;

  for (const [start, end] of indices) {
    // before match
    if (start > last) {
      chars.push(
        <Text key={`pre-${start}`} color={isSelected ? "cyan" : "white"} bold={isSelected}>
          {text.slice(last, start)}
        </Text>
      );
    }
    // matched range — bright cyan + underline
    chars.push(
      <Text key={`match-${start}`} color="cyan" bold underline>
        {text.slice(start, end + 1)}
      </Text>
    );
    last = end + 1;
  }

  // after last match
  if (last < text.length) {
    chars.push(
      <Text key="post" color={isSelected ? "cyan" : "white"} bold={isSelected}>
        {text.slice(last)}
      </Text>
    );
  }

  return <>{chars}</>;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function FuzzyPicker({
  projects,
  placeholder = "type to search projects...",
  onSelect,
  onCancel,
  filterStatus,
}: FuzzyPickerProps) {
  const pool = filterStatus
    ? projects.filter((p) => p.status === filterStatus)
    : projects;

  const fuse = new Fuse(pool, FUSE_OPTIONS);

  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);

  // Results: if empty query show all, else fuse results
  const results: Array<{
    item: ProjectRecord;
    nameIndices?: readonly [number, number][];
    pathIndices?: readonly [number, number][];
    score?: number;
  }> = query.trim() === ""
    ? pool.map((item) => ({ item }))
    : fuse.search(query).map((r) => ({
        item: r.item,
        score: r.score,
        nameIndices: r.matches?.find((m) => m.key === "name")?.indices,
        pathIndices: r.matches?.find((m) => m.key === "rootPath")?.indices,
      }));

  const clampedCursor = Math.min(cursor, Math.max(0, results.length - 1));

  useInput((input, key) => {
    if (key.escape || (key.ctrl && input === "c")) {
      onCancel();
      return;
    }

    if (key.return) {
      const selected = results[clampedCursor];
      if (selected) onSelect(selected.item);
      return;
    }

    if (key.upArrow || (key.ctrl && input === "p")) {
      setCursor((c) => Math.max(0, c - 1));
      return;
    }

    if (key.downArrow || (key.ctrl && input === "n")) {
      setCursor((c) => Math.min(results.length - 1, c + 1));
      return;
    }

    if (key.backspace || key.delete) {
      setQuery((q) => q.slice(0, -1));
      setCursor(0);
      return;
    }

    // Printable chars
    if (input && !key.ctrl && !key.meta && input.length === 1) {
      setQuery((q) => q + input);
      setCursor(0);
    }
  });

  return (
    <Box flexDirection="column" paddingX={1}>
      {/* Search input */}
      <Box borderStyle="round" borderColor="cyan" paddingX={1} marginBottom={1}>
        <Text color="cyan" bold>❯ </Text>
        {query.length > 0 ? (
          <Text color="white">{query}</Text>
        ) : (
          <Text dimColor>{placeholder}</Text>
        )}
        <Text color="cyan">█</Text>
      </Box>

      {/* Results */}
      {results.length === 0 && (
        <Box marginLeft={2}>
          <Text color="red" dimColor>no matches for "{query}"</Text>
        </Box>
      )}

      {results.slice(0, 8).map((r, i) => {
        const isSelected = i === clampedCursor;
        const statusColor = r.item.status === "zipped" ? "blue" : "cyan";
        const statusIcon = r.item.status === "zipped" ? "◉" : "●";

        return (
          <Box key={r.item.id} flexDirection="column" marginBottom={0}>
            <Box gap={1}>
              <Text color={isSelected ? "cyan" : "white"} bold={isSelected}>
                {isSelected ? `${sym.pointer} ` : "  "}
              </Text>
              <Text color={statusColor}>{statusIcon} </Text>
              {highlightMatch(r.item.name, r.nameIndices, isSelected)}
              <Text dimColor>  {r.item.detectedStack.join(", ")}</Text>
            </Box>
            {/* Path shown below name, indented */}
            <Box marginLeft={4}>
              <Text dimColor color={isSelected ? "blue" : undefined}>
                {highlightMatch(r.item.rootPath, r.pathIndices, false)}
              </Text>
            </Box>
          </Box>
        );
      })}

      {/* Overflow hint */}
      {results.length > 8 && (
        <Box marginLeft={2} marginTop={1}>
          <Text dimColor>+{results.length - 8} more — keep typing to narrow</Text>
        </Box>
      )}

      {/* Hints */}
      <Box marginTop={1} gap={3}>
        <Text dimColor color="blue">↑↓ / ctrl+p/n  navigate</Text>
        <Text dimColor color="blue">enter  select</Text>
        <Text dimColor color="red">esc  cancel</Text>
      </Box>
    </Box>
  );
}