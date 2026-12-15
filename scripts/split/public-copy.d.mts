/** The tools that the copy runs as processes, apart from Git. */
export type SplitTool = "cargo" | "npm";

/** The exit status and the output of one tool run. */
export interface ToolRun {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** Run the tool with the arguments in the folder `cwd`, and resolve its exit status and output. */
export type ToolRunner = (
  tool: SplitTool,
  args: readonly string[],
  cwd: string,
) => Promise<ToolRun>;

/** The inputs of one copy. */
export interface CopyOptions {
  /** The root of the repository to copy. */
  readonly source: string;
  /** The root of the Git work tree that receives the copy. */
  readonly target: string;
  /** Runs Cargo and npm. Git runs as a process directly. */
  readonly runner: ToolRunner;
  /** The environment of the Git children. The default is `process.env`. */
  readonly environment?: NodeJS.ProcessEnv;
}

/** A glob of the public list and the number of files that it matches. */
export interface GlobCount {
  readonly glob: string;
  readonly files: number;
}

/** The counts and the warnings of a staged copy. */
export interface CopyReport {
  /** The ID of the commit that the copy holds: `HEAD` of the source. */
  readonly commit: string;
  /** The files of that commit. */
  readonly trackedFiles: number;
  /** Each glob of the public list, in the order of the list. */
  readonly globs: readonly GlobCount[];
  /** The public files copied. */
  readonly publicFiles: number;
  /** The files of the commit that the copy leaves out. */
  readonly privateFiles: number;
  /** The tracked files of the target that the install step removed first. */
  readonly removedFiles: number;
  /** The root files that the copy generated, as repository paths. */
  readonly generatedFiles: readonly string[];
  readonly warnings: readonly string[];
}

/** A copy that stopped, with every problem that it found. */
export class CopyFailure extends Error {
  constructor(
    problems: readonly string[],
    warnings: readonly string[],
    written: boolean,
  );
  readonly problems: readonly string[];
  readonly warnings: readonly string[];
  /**
   * Whether the copy changed the target before it stopped: true once the
   * install step removed the tracked files of the target.
   */
  readonly written: boolean;
}

/**
 * Write the public copy of `HEAD` of the source into the target work tree,
 * and stage it. Reject with a CopyFailure that holds every problem found. The
 * target changes only in the install step, after every check passed.
 */
export function copyPublicPaths(options: CopyOptions): Promise<CopyReport>;
