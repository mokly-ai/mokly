/**
 * The selections of other readers over one frame, which
 * `@mokly/ui/canvas-selection` draws in its form for people. The selections
 * of one element stand together, each person once, in the order that the
 * host gives, so each further person's outline stands further out. A
 * selected instance takes its box on the frame, cut to the frame's edges,
 * and hides while the frame's ready usage lacks it.
 */

import { useMemo, type ReactNode } from "react";

import { CanvasSelection } from "@mokly/ui/canvas-selection";
import type { Person } from "@mokly/ui/person-avatar";

import type { RemoteSelection } from "../host/presence.js";

import type { CanvasFrameSize } from "./canvas_frame_size.js";
import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasSelected } from "./canvas_selection.js";
import { sameFrameRef, stageFrameRef } from "./canvas_stage_geometry.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameSession,
} from "./frame_registry.js";
import { useSelectionBoxModel } from "./selection_box_model.js";
import { boxOnFrame } from "./selection_overlay.js";

/** The people who selected one element of a frame: an instance, or the frame. */
interface SelectedElement {
  /** The instance's key, or undefined for the frame itself. */
  key: string | undefined;
  people: Person[];
}

/** The elements of a frame that other readers selected, in the host's order. */
function selectedElements(
  plan: CanvasFramePlan,
  selections: readonly RemoteSelection[],
): SelectedElement[] {
  const frame = stageFrameRef(plan);
  const elements = new Map<string, SelectedElement & { ids: Set<string> }>();
  for (const { person, selection } of selections) {
    if (!sameFrameRef(selection.frame, frame)) continue;
    const element = elements.get(selection.key ?? "") ?? {
      ids: new Set<string>(),
      key: selection.key,
      people: [],
    };
    elements.set(selection.key ?? "", element);
    if (element.ids.has(person.id)) continue;
    element.ids.add(person.id);
    element.people.push({
      color: person.color,
      kind: person.kind,
      name: person.name,
    });
  }
  return [...elements.values()].map(({ key, people }) => ({ key, people }));
}

/** The selection of one instance, at its measured box on the frame. */
function InstanceSelection({
  frame,
  instance,
  name,
  people,
  session,
  size,
}: {
  /** The key of the instance's frame. */
  frame: string;
  instance: string;
  /** The instance's component, while the frame's usage holds the instance. */
  name: string | undefined;
  people: readonly Person[];
  session: ShellFrameSession | undefined;
  size: CanvasFrameSize;
}) {
  const registry = useOptionalShellFrameRegistry();
  const selected = useMemo<CanvasSelected>(
    () => ({ kind: "instance", copy: undefined, frame, key: instance }),
    [frame, instance],
  );
  const reading = useSelectionBoxModel(registry, session, selected);
  const box = reading ? boxOnFrame(reading.box, size) : undefined;
  return box && name !== undefined ? (
    <CanvasSelection box={box} kind="instance" name={name} people={people} />
  ) : null;
}

/** What the selections of other readers draw over a frame. */
export function remoteSelectionOverlay({
  nameOf,
  plan,
  selections,
  session,
  size,
}: {
  /** The component of an instance of the frame, by its key. */
  nameOf(key: string): string | undefined;
  plan: CanvasFramePlan;
  selections: readonly RemoteSelection[];
  session: ShellFrameSession | undefined;
  size: CanvasFrameSize;
}): ReactNode {
  return selectedElements(plan, selections).map(({ key, people }) =>
    key === undefined ? (
      <CanvasSelection
        key="frame"
        kind="frame"
        name={plan.label}
        people={people}
      />
    ) : (
      <InstanceSelection
        frame={plan.key}
        instance={key}
        key={key}
        name={nameOf(key)}
        people={people}
        session={session}
        size={size}
      />
    ),
  );
}
