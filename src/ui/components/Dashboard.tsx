import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import { getStashedSize, getDirSize } from "../../core/zipper.js";
import { existsSync } from "fs";
import { config } from "../../utils/api.js";
import { ProjectRecord } from "../../types/types.js";
import { sym } from "../../utils/theme.js";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ProjectWithSize extends ProjectRecord {
  displaySize: string;
}

interface DashboardProps {
  onLock: (project: ProjectRecord) => void;
  onRelease: (project: ProjectRecord) => void;
  onAdd: () => void;
  onQuit: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function Dashboard({ onLock, onRelease, onAdd, onQuit }: DashboardProps) {
  const [projects, setProjects] = useState<ProjectWithSize[]>([]);
  const [cursor, setCursor] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const raw = config.getProjects();
      const withSizes = await Promise.all(
        raw.map(async (p) => {
          let displaySize = "?";
          if (p.status === "zipped") {
            displaySize = await getStashedSize(p);
          } else {
            // Sum up sizes of active target paths
            const sizes = await Promise.all(
              p.targets.map((t) =>
                existsSync(t.absolutePath)
                  ? getDirSize(t.absolutePath)
                  : Promise.resolve("0")
              )
            );
            displaySize = sizes.find((s) => s !== "0") ?? "?";
          }
          return { ...p, displaySize };
        })
      );
      setProjects(withSizes);
      setLoading(false);
    }
    load();
  }, []);

  useInput((input, key) => {
    if (input === "q" || key.escape) { onQuit(); return; }
    if (input === "a") { onAdd(); return; }
    if (key.upArrow || input === "k") {
      setCursor((c) => Math.max(0, c - 1));
      return;
    }
    if (key.downArrow || input === "j") {
      setCursor((c) => Math.min(projects.length - 1, c + 1));
      return;
    }
    const selected = projects[cursor];
    if (!selected) return;
    if (input === "l" && selected.status === "active") { onLock(selected); return; }
    if (input === "r" && selected.status === "zipped") { onRelease(selected); return; }
  });

  const active = projects.filter((p) => p.status === "active");
  const stashed = projects.filter((p) => p.status === "zipped");

  return (
    <Box flexDirection="column" paddingX={1} paddingY={0}>

      {/* Section: Active projects */}
      <Box marginBottom={1}>
        <Text bold color="cyan">● Active  </Text>
        <Text dimColor>({active.length})</Text>
      </Box>

      {active.length === 0 && (
        <Box marginLeft={2} marginBottom={1}>
          <Text dimColor>none — all projects are stashed</Text>
        </Box>
      )}

      {active.map((p, i) => {
        const globalIdx = projects.indexOf(p);
        const isSelected = globalIdx === cursor;
        return (
          <ProjectRow key={p.id} project={p} isSelected={isSelected} action="l  lock" />
        );
      })}

      {/* Section: Stashed projects */}
      <Box marginTop={1} marginBottom={1}>
        <Text bold color="blue">◉ Stashed  </Text>
        <Text dimColor>({stashed.length})</Text>
      </Box>

      {stashed.length === 0 && (
        <Box marginLeft={2} marginBottom={1}>
          <Text dimColor>none — all projects are active</Text>
        </Box>
      )}

      {stashed.map((p) => {
        const globalIdx = projects.indexOf(p);
        const isSelected = globalIdx === cursor;
        return (
          <ProjectRow key={p.id} project={p} isSelected={isSelected} action="r  release" />
        );
      })}

      {/* Footer hints */}
      <Box marginTop={1} borderStyle="single" borderColor="blue" paddingX={1}>
        <Text dimColor color="blue">a  add project    </Text>
        <Text dimColor color="cyan">l  lock    </Text>
        <Text dimColor color="cyan">r  release    </Text>
        <Text dimColor color="red">q  quit</Text>
      </Box>
    </Box>
  );
}

// ─── Project Row ──────────────────────────────────────────────────────────────

function ProjectRow({
  project,
  isSelected,
  action,
}: {
  project: ProjectWithSize;
  isSelected: boolean;
  action: string;
}) {
  const pointer = isSelected ? `${sym.pointer} ` : "  ";
  const nameColor = isSelected ? "cyan" : "white";
  const stackLabel = project.detectedStack.join(", ");

  return (
    <Box marginLeft={1} gap={2}>
      <Text color={nameColor} bold={isSelected}>
        {pointer}
        {project.name}
      </Text>
      <Text dimColor>{project.displaySize}</Text>
      <Text color="blue" dimColor>{stackLabel}</Text>
      <Text dimColor>{project.rootPath}</Text>
      {isSelected && <Text color="cyan" dimColor>  {action}</Text>}
    </Box>
  );
}
