import { createContext } from "react";

import { sameJsonValue } from "../catalogue/json_values.js";
import type {
  FrameRef,
  StagePointer,
  StageSelection,
  StageView,
  StageViewEvent,
  StageViewOptions,
} from "../host/presence.js";
import type { ViewerEvents } from "../host/types.js";

import type { Point } from "./canvas_stage_geometry.js";
import { runCleanup } from "./cleanup.js";

interface StagePresenceSource {
  readPointer(): StagePointer | null | undefined;
  readView(): StageViewEvent | undefined;
  showPoint(frame: FrameRef, point: Point): void;
  setView(view: StageView, options?: StageViewOptions): void;
}

/** Deliver the current stage of one embedded viewer to its host. */
export class StagePresence {
  private source: StagePresenceSource | undefined;
  private markers: ((id: string) => void) | undefined;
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
      this.clearReports();
    };
  }

  private clearReports(): void {
    const { onStagePointer, onStageSelectionChange, onStageViewChange } =
      this.events();
    const { pointer, selection, view } = this;
    this.pointer = null;
    this.selection = null;
    this.view = undefined;
    runCleanup([
      () => {
        if (selection) onStageSelectionChange?.(null);
      },
      () => {
        if (view) onStageViewChange?.({ view: null, reader: false });
      },
      () => {
        if (pointer) onStagePointer?.(null);
      },
    ]);
  }

  reportsView = (): boolean => this.events().onStageViewChange !== undefined;

  attach(source: StagePresenceSource): () => void {
    this.source = source;
    this.refresh();
    return () => {
      if (this.source !== source) return;
      this.source = undefined;
      this.refresh();
    };
  }

  setView(view: StageView, options?: StageViewOptions): void {
    if (this.running) this.source?.setView(view, options);
  }

  /** The marker layer's way to show the part of one of its markers. */
  attachMarkers(show: (id: string) => void): () => void {
    this.markers = show;
    return () => {
      if (this.markers === show) this.markers = undefined;
    };
  }

  showMarker(id: string): void {
    if (this.running) this.markers?.(id);
  }

  showPoint(frame: FrameRef, point: Point): void {
    if (this.running) this.source?.showPoint(frame, point);
  }

  reportSelection(selection: StageSelection | null): void {
    const report = this.events().onStageSelectionChange;
    if (!this.running || !report || sameJsonValue(this.selection, selection))
      return;
    this.selection = selection;
    report(selection);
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
      if (event && (event.reader || !sameJsonValue(this.view, event.view))) {
        this.view = event.view;
        onStageViewChange(event);
      }
    } else this.view = undefined;
    if (!this.running) return;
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
