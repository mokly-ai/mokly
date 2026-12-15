export function assertNoCryptoLibrary(output: string): void;
export function inspectNativeTls(
  binary: string,
  os?: string,
  execute?: (
    file: string,
    args: string[],
  ) => Promise<{ stdout: string; stderr: string }>,
  /** Receives each warning line. Standard error is the default. */
  warn?: (line: string) => void,
): Promise<string>;
