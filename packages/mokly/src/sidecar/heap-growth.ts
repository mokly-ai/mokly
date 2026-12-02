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

/** Apply the growth factor requested by the native one-shot launcher. */
export function configureHeapGrowth(
  percent: string | undefined,
  probe: (flag: string) => boolean = supportsFlag,
  setFlags: (flag: string) => void = setFlagsFromString,
): void {
  if (percent !== "100") return;
  const flag = `--heap-growing-percent=${percent}`;
  if (probe(flag)) setFlags(flag);
}
