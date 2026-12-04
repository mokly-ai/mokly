import { createContext } from "react";

import { sameJsonValue } from "../catalogue/json_values.js";
import type {
  StagePointer,
  StageSelection,
  StageView,
  StageViewEvent,
  ViewerEvents,
} from "../host/types.js";

interface StagePresenceSource {
  readPointer(): StagePointer | null | undefined;
  readView(): StageViewEvent | undefined;
  setView(view: StageView): void;
}

/** Deliver the current stage of one embedded viewer to its host. */
export class StagePresence {
  private source: StagePresenceSource | undefined;
  private running = false;
  private pending: number | undefined;
  private pointer: StagePointer | null = null;
  private view: StageView | null | undefined;
  private selection: StageSelection | null = null;

  constructor(private readonly events: () => ViewerEvents) {}

  start(): () => void {
    this.running = true;
    this.refresh();
    return () => {
      this.running = false;
      if (this.pending !== undefined) cancelAnimationFrame(this.pending);
      this.pending = undefined;
    };
  }

  attach(source: StagePresenceSource): () => void {
    this.source = source;
    this.refresh();
    return () => {
      if (this.source !== source) return;
      this.source = undefined;
      this.refresh();
    };
  }

  setView(view: StageView): void {
    this.source?.setView(view);
  }

  reportSelection(selection: StageSelection | null): void {
    if (!this.running || sameJsonValue(this.selection, selection)) return;
    this.selection = selection;
    this.events().onStageSelectionChange?.(selection);
  }

  refresh = (): void => {
    if (!this.running || this.pending !== undefined) return;
    const { onStagePointer, onStageViewChange } = this.events();
    if (!onStagePointer && !onStageViewChange) return;
    this.pending = requestAnimationFrame(() => {
      this.pending = undefined;
      this.reportStage();
    });
  };

  private reportStage(): void {
    const { onStagePointer, onStageViewChange } = this.events();
    if (onStageViewChange) {
      const event = this.source
        ? this.source.readView()
        : { view: null, reader: false };
      if (event && !sameJsonValue(this.view, event.view)) {
        this.view = event.view;
        onStageViewChange(event);
      }
    } else this.view = undefined;
    if (onStagePointer) {
      const pointer = this.source ? this.source.readPointer() : null;
      if (pointer !== undefined && !sameJsonValue(this.pointer, pointer)) {
        this.pointer = pointer;
        onStagePointer(pointer);
      }
    } else this.pointer = null;
  }
}

export const StagePresenceContext = createContext<StagePresence | undefined>(
  undefined,
);
