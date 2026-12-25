import type { ViewerError } from "./types.js";

export type ViewerSourceChange = {
  kind: "failed";
  error: ViewerError;
  retry(): void;
};
