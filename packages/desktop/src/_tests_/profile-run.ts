import { rmSync } from "node:fs";

import { test as base } from "@playwright/test";
import type { ElectronApplication, TestInfo } from "@playwright/test";

import { printKeptProfile } from "./electron-output";
import { launch, profileDirectory } from "./shell";

/** One Electron profile and the launches of the shell that use it. */
export interface ProfileRun {
  /** The profile directory that each launch of the run uses. */
  readonly profile: string;
  /** Launch the shell with the profile. The run closes the launch at its end. */
  open(): Promise<ElectronApplication>;
}

/**
 * A run and the steps that end it. A failed run prints where its profile
 * stays before it closes any launch, so that a hung close cannot hide the
 * evidence. Only a passed run whose launches all closed removes its profile.
 */
class Run implements ProfileRun {
  private readonly launched: ElectronApplication[] = [];
  private printed = false;
  private closed = false;

  constructor(readonly profile: string) {}

  readonly open = (): Promise<ElectronApplication> =>
    launch(this.profile, (electron) => {
      this.launched.push(electron);
    });

  /** Print where the profile stays, one time. */
  keep(): void {
    if (this.printed) return;
    this.printed = true;
    printKeptProfile(this.profile);
  }

  /** Close each launch, and throw an error that names each failed close. */
  async close(): Promise<void> {
    const failures: string[] = [];
    for (const electron of this.launched) {
      try {
        await electron.close();
      } catch (error) {
        failures.push(String(error));
      }
    }
    if (failures.length > 0)
      throw new Error(`Electron did not close: ${failures.join("; ")}`);
    this.closed = true;
  }

  /** Remove the profile of a passed run whose launches closed, or keep it. */
  finish(passed: boolean): void {
    if (passed && this.closed)
      rmSync(this.profile, { recursive: true, force: true });
    else this.keep();
  }
}

/**
 * Run `checks` with the launches of `profile` outside a test, such as in the
 * global setup. The error of the checks stays the error of the call, and a
 * close error after it is printed.
 */
export async function withProfile(
  profile: string,
  checks: (run: ProfileRun) => Promise<void>,
): Promise<void> {
  const run = new Run(profile);
  let failure: { error: unknown } | undefined;
  try {
    await checks(run);
  } catch (error) {
    failure = { error };
    run.keep();
  }
  try {
    await run.close();
  } catch (error) {
    if (failure) console.error(String(error));
    else failure = { error };
  }
  run.finish(failure === undefined);
  if (failure) throw failure.error;
}

/** The run of one test, which the final result of the test ends. */
interface TestRun {
  run: Run;
  testInfo: TestInfo;
}

/**
 * The desktop smoke test, whose `shell` fixture owns one run of a new
 * profile. The teardown of the test closes the run. The teardown of the
 * worker ends it from the final result of the test, so that a failure in a
 * later teardown, such as a close that outlasts the time limit, also keeps
 * the profile.
 */
export const test = base.extend<{ shell: ProfileRun }, { runs: TestRun[] }>({
  runs: [
    // Playwright requires the fixture argument to be a destructuring pattern,
    // even when nothing is used; the lint rule is disabled here for that reason.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const runs: TestRun[] = [];
      await use(runs);
      for (const { run, testInfo } of runs)
        run.finish(testInfo.status === testInfo.expectedStatus);
    },
    { scope: "worker" },
  ],
  shell: async ({ runs }, use, testInfo) => {
    const run = new Run(profileDirectory("profile"));
    runs.push({ run, testInfo });
    await use(run);
    if (testInfo.status !== testInfo.expectedStatus) run.keep();
    await run.close();
  },
});
