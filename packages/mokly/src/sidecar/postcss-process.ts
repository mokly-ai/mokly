import type { ChildProcess } from "node:child_process";

import type { CssResult } from "../generated/sidecar/CssResult.js";
import type { PostcssFailure } from "../generated/sidecar/PostcssFailure.js";
import type { ProcessCssParams } from "../generated/sidecar/ProcessCssParams.js";
import type { RemoteError } from "../generated/sidecar/RemoteError.js";

import { SidecarError, detail } from "./errors.js";
import type { FailedLookups } from "./failed-lookups.js";

interface Reply {
  id: number;
  result?: CssResult;
  error?: string;
  postcss?: PostcssFailure;
  lookups?: FailedLookups;
  folders?: RemoteError["folders"];
}

interface PhaseMessage {
  event: "postcss-phase";
  line: string;
}

/** Failure state outlives individual requests, including asynchronous source lookup. */
export class PostcssProcess {
  private failure: SidecarError | undefined;
  private pending = new Map<
    number,
    {
      resolve(result: CssResult): void;
      reject(error: Error): void;
    }
  >();

  constructor(
    readonly child: ChildProcess,
    private readonly failed: () => void,
    private readonly phase: (line: string) => void = () => {},
  ) {
    child.on("error", (error) => this.fail(error));
    child.once("exit", (code, signal) =>
      this.fail(new Error(`PostCSS worker exited with ${signal ?? code}`)),
    );
    child.once("disconnect", () =>
      this.fail(new Error("PostCSS worker disconnected")),
    );
    child.on("message", (message: Reply | PhaseMessage) => {
      // A child can reply after a process failure rejected and cleared its work.
      if (this.failure) return;
      if (!("id" in message)) {
        this.phase(message.line);
        return;
      }
      const pending = this.pending.get(message.id)!;
      this.pending.delete(message.id);
      if (message.error)
        pending.reject(
          Object.assign(
            new SidecarError("bundle-failed", message.error, message.postcss),
            { lookups: message.lookups, folders: message.folders },
          ),
        );
      else pending.resolve(message.result!);
    });
  }

  send(message: object): void {
    if (this.failure) return;
    try {
      this.child.send(message, (error) => {
        if (error) this.fail(error);
      });
    } catch (error) {
      this.fail(error);
    }
  }

  request(id: number, params: ProcessCssParams): Promise<CssResult> {
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.send({ id, params });
    });
  }

  private fail(error: unknown): void {
    if (this.failure) return;
    this.failure = new SidecarError("bundle-failed", detail(error));
    for (const pending of this.pending.values()) pending.reject(this.failure);
    this.pending.clear();
    this.failed();
    if (this.child.exitCode === null && this.child.signalCode === null)
      this.child.kill("SIGKILL");
  }
}
