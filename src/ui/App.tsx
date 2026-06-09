import React, { useState, useEffect } from "react";
import { Box, Text, useApp } from "ink";
import { config } from "../utils/api.js";
import { banner } from "../utils/theme.js";
import { Dashboard } from "./components/Dashboard.js";
import { FuzzyPicker } from "./components/FuzzyPicker.js";
import { InitFlow } from "./initFlow.js";
import { LockCommand } from "./components/LockCommand.js";
import { ReleaseCommand } from "./components/ReleaseCommand.js";
import { AddProject } from "./components/AddProject.js";

// ─── CLI Args Shape ───────────────────────────────────────────────────────────

export interface CliArgs {
  command?: "lock" | "release" | "init" | "list";
  name?: string;
  path?: string;
  cwd: string;
}

// ─── Screen Type ──────────────────────────────────────────────────────────────

type Screen =
  | "banner"          // brief splash
  | "init"            // first-run or reconfigure
  | "dashboard"       // main hub
  | "add_project"     // add a new project to track
  | "fuzzy_lock"      // pick a project to lock via fuzzy search
  | "fuzzy_release"   // pick a project to release
  | "lock"            // LockCommand flow
  | "release"         // ReleaseCommand flow
  | "result";         // final success/error message

// ─── App ──────────────────────────────────────────────────────────────────────

export function App({ args }: { args: CliArgs }) {
  const { exit } = useApp();

  const [screen, setScreen] = useState<Screen>("banner");
  const [reconfigure, setReconfigure] = useState(false);
  const [lockTarget, setLockTarget] = useState<{ name?: string; path?: string } | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<{ name?: string; path?: string } | null>(null);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const [bannerShown, setBannerShown] = useState(false);

  // ── Boot ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    const t = setTimeout(() => {
      setBannerShown(true);
      route();
    }, 600);
    return () => clearTimeout(t);
  }, []);

  function route() {
    const initialized = config.isInitialized();

    if (args.command === "init") {
      setReconfigure(true);
      setScreen("init");
      return;
    }

    if (!initialized) {
      setScreen("init");
      return;
    }

    if (args.command === "lock") {
      if (args.name || args.path) {
        setLockTarget({ name: args.name, path: args.path });
        setScreen("lock");
      } else {
        setScreen("fuzzy_lock");
      }
      return;
    }

    if (args.command === "release") {
      if (args.name || args.path) {
        setReleaseTarget({ name: args.name, path: args.path });
        setScreen("release");
      } else {
        setScreen("fuzzy_release");
      }
      return;
    }

    setScreen("dashboard");
  }

  function showResult(success: boolean, message: string) {
    setResult({ success, message });
    setScreen("result");
    setTimeout(() => exit(), 1800);
  }

  // ── Render ────────────────────────────────────────────────────────────────

  if (screen === "banner" || !bannerShown) {
    return (
      <Box flexDirection="column" paddingY={1}>
        <Text>{banner()}</Text>
      </Box>
    );
  }

  if (screen === "init") {
    return (
      <Box flexDirection="column">
        <InitFlow
          reconfigure={reconfigure}
          onDone={() => setScreen("dashboard")}
          onCancel={() => exit()}
        />
      </Box>
    );
  }

  if (screen === "dashboard") {
    return (
      <Box flexDirection="column">
        <Box marginBottom={1}>
          <Text bold color="cyan">stash  </Text>
          <Text dimColor color="blue">{config.getZipStorePath()}</Text>
        </Box>
        <Dashboard
          onLock={(p) => {
            setLockTarget({ name: p.name, path: p.rootPath });
            setScreen("lock");
          }}
          onRelease={(p) => {
            setReleaseTarget({ name: p.name, path: p.rootPath });
            setScreen("release");
          }}
          onAdd={() => setScreen("add_project")}
          onQuit={() => exit()}
        />
      </Box>
    );
  }

  if (screen === "add_project") {
    return (
      <Box flexDirection="column">
        <Box marginBottom={1}>
          <Text bold color="cyan">Add project</Text>
          <Text dimColor>  — track a new folder</Text>
        </Box>
        <AddProject
          onDone={() => setScreen("dashboard")}
          onCancel={() => setScreen("dashboard")}
        />
      </Box>
    );
  }

  if (screen === "fuzzy_lock") {
    const projects = config.getProjects();
    return (
      <Box flexDirection="column">
        <Box marginBottom={1}>
          <Text bold color="cyan">Lock a project</Text>
          <Text dimColor>  — search for it</Text>
        </Box>
        <FuzzyPicker
          projects={projects}
          placeholder="search projects to lock..."
          filterStatus="active"
          onSelect={(p) => {
            setLockTarget({ name: p.name, path: p.rootPath });
            setScreen("lock");
          }}
          onCancel={() => setScreen("dashboard")}
        />
      </Box>
    );
  }

  if (screen === "fuzzy_release") {
    const projects = config.getProjects();
    return (
      <Box flexDirection="column">
        <Box marginBottom={1}>
          <Text bold color="cyan">Release a project</Text>
          <Text dimColor>  — search for it</Text>
        </Box>
        <FuzzyPicker
          projects={projects}
          placeholder="search stashed projects..."
          filterStatus="zipped"
          onSelect={(p) => {
            setReleaseTarget({ name: p.name, path: p.rootPath });
            setScreen("release");
          }}
          onCancel={() => setScreen("dashboard")}
        />
      </Box>
    );
  }

  if (screen === "lock") {
    return (
      <LockCommand
        nameArg={lockTarget?.name}
        pathArg={lockTarget?.path}
        cwd={args.cwd}
        onDone={showResult}
        onCancel={() => setScreen("dashboard")}
      />
    );
  }

  if (screen === "release") {
    return (
      <ReleaseCommand
        nameArg={releaseTarget?.name}
        pathArg={releaseTarget?.path}
        cwd={args.cwd}
        onDone={showResult}
        onCancel={() => setScreen("dashboard")}
      />
    );
  }

  if (screen === "result" && result) {
    return (
      <Box paddingX={1} paddingY={1}>
        <Text bold color={result.success ? "cyan" : "red"}>
          {result.success ? "✔" : "✖"}  {result.message}
        </Text>
      </Box>
    );
  }

  return null;
}