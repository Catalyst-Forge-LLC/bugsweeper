import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import type { UiSweepState } from "#lib/types";
import { projectRoot } from "./config";
import { SweepError, buildSweepArgs, type SweepRequest } from "./sweep-args";

interface ActiveSweep {
  proc: ChildProcess;
  mode: "repo" | "workspace";
  startedAt: string;
  target: string;
  lines: string[];
  partial: string;
  stopping: boolean;
}

const MAX_LINES = 2000;
let current: ActiveSweep | null = null;

function pushLine(line: string) {
  if (!current) return;
  current.lines.push(line);
  if (current.lines.length > MAX_LINES) current.lines.splice(0, current.lines.length - MAX_LINES);
}

function consume(chunk: Buffer) {
  if (!current) return;
  current.partial += chunk.toString("utf8");
  const parts = current.partial.split(/\r?\n/);
  current.partial = parts.pop() ?? "";
  for (const line of parts) pushLine(line);
}

export function uiSweepState(): UiSweepState & { lines: string[] } {
  const running = !!current && current.proc.exitCode === null && current.proc.signalCode === null && !current.stopping;
  return {
    running,
    mode: current?.mode ?? null,
    startedAt: current?.startedAt ?? null,
    pid: running ? current?.proc.pid ?? null : current?.proc.pid ?? null,
    target: current?.target ?? null,
    exitCode: current?.proc.exitCode ?? null,
    lines: current?.lines.slice(-500) ?? [],
  };
}

export function stopUiSweep(): { stopped: boolean; pid: number | null } {
  if (!current || current.proc.exitCode !== null || current.proc.signalCode !== null) {
    return { stopped: false, pid: null };
  }
  current.stopping = true;
  const pid = current.proc.pid ?? null;
  current.proc.kill("SIGTERM");
  pushLine("[bugsweeper] stop requested");
  return { stopped: true, pid };
}

export function startUiSweep(input: Omit<SweepRequest, "engineDir"> & { engineDir?: string }): UiSweepState {
  if (current && current.proc.exitCode === null && current.proc.signalCode === null && !current.stopping) {
    throw new SweepError("A UI sweep is already running. Stop it before starting another. External sweeps are left alone.", 409);
  }
  const engineDir = input.engineDir ?? path.join(projectRoot(), "engine");
  const args = buildSweepArgs({ ...input, engineDir });
  const child = spawn(process.execPath, args, {
    cwd: projectRoot(),
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  current = {
    proc: child,
    mode: input.mode,
    startedAt: new Date().toISOString(),
    target: path.resolve(input.target),
    lines: [`[bugsweeper] started ${input.mode} sweep`],
    partial: "",
    stopping: false,
  };
  child.stdout?.on("data", consume);
  child.stderr?.on("data", consume);
  child.on("exit", (code, signal) => {
    const run = current;
    if (!run || run.proc !== child) return;
    if (run.partial) {
      pushLine(run.partial);
      run.partial = "";
    }
    pushLine(`[bugsweeper] exited ${signal ? "on " + signal : "code " + (code ?? 1)}`);
  });
  child.on("error", (err: Error) => {
    pushLine("[bugsweeper] failed to start: " + err.message);
  });
  return uiSweepState();
}
