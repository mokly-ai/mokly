/** One inspection operation of a shell root, with the cause of its end. */

import type { ShellInspectionEnd } from "./frame_inspection_types.js";

export class InspectionOperation {
  readonly cancellation = new AbortController();
  /** Why the operation ended, once it ended. */
  end: ShellInspectionEnd | undefined;
  /** The operation of the kept highlight that this restore brought back. */
  restored: InspectionOperation | undefined;

  constructor(readonly id: number) {}

  /** End the operation and its work. The first cause stays. */
  stop(end: ShellInspectionEnd): void {
    this.end ??= end;
    this.cancellation.abort();
  }
}
