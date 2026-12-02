import { buildLiveness, type LivenessTimer } from "./build_liveness.js";
import { inputProfile } from "./input_profile.js";
import { start, stop, type Running } from "./process.js";
import { finishRun } from "./run_output.js";

interface BuildRun {
  root: string;
  name: string;
  args: string[];
  memoryStopKiB: number;
  sidecarTimeoutMs: number | undefined;
  deadlineMs: number;
  livenessTimer: LivenessTimer | undefined;
  environment: NodeJS.ProcessEnv;
  observe(running: Running, source: string): { directory(): string | null };
}

/** Measure one build process and save its timing, memory, and terminal output. */
export async function measureBuild(run: BuildRun) {
  const beginning = performance.now();
  const running = start(
    run.args,
    run.root,
    run.memoryStopKiB,
    run.sidecarTimeoutMs,
    {
      environment: run.environment,
      onOutputLine: () => liveness.line(),
    },
  );
  const liveness = buildLiveness(
    running,
    run.root,
    run.deadlineMs,
    () => stop(running),
    run.livenessTimer,
  );
  try {
    const announcement = run.observe(running, run.name);
    await liveness.wait();
    if (running.child.signalCode !== null)
      throw new Error("Build exceeded the harness liveness deadline");
    const elapsedMs = performance.now() - beginning;
    const memory = await running.finishMemory();
    return {
      elapsedMs,
      cacheDirectory: announcement.directory(),
      ...memory,
      inputProfile: inputProfile(running.timings, memory.observations),
    };
  } finally {
    liveness.finish();
    await finishRun(run.root, run.name, running).catch((error) => {
      if (!liveness.expired) throw error;
    });
  }
}
