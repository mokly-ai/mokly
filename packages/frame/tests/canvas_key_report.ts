import type { CanvasKeyEvent } from "../src/frame_adapter.js";

export function keyReport(
  key: string,
  fields: Partial<Omit<CanvasKeyEvent, "type" | "key">> = {},
): CanvasKeyEvent {
  return {
    type: "canvas-key",
    key,
    code: "",
    shift: false,
    mod: null,
    repeat: false,
    ...fields,
  };
}
