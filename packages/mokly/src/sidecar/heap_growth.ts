import { spawnSync } from "node:child_process";
import { setFlagsFromString } from "node:v8";

function supportsFlag(flag: string): boolean {
  return (
    spawnSync(process.execPath, [flag, "-e", ""], {
      stdio: "ignore",
      env: { ...process.env, NODE_OPTIONS: "" },
      windowsHide: true,
    }).status === 0
  );
}

/** A whole percent from 1 to 100, as the native one-shot launcher writes it. */
const GROWTH_PERCENT = /^(?:100|[1-9][0-9]?)$/;

/** Apply the heap growth percent requested by the native one-shot launcher. */
export function configureHeapGrowth(
  percent: string | undefined,
  probe: (flag: string) => boolean = supportsFlag,
  setFlags: (flag: string) => void = setFlagsFromString,
): void {
  if (percent === undefined || !GROWTH_PERCENT.test(percent)) return;
  const flag = `--heap-growing-percent=${percent}`;
  if (probe(flag)) setFlags(flag);
}
