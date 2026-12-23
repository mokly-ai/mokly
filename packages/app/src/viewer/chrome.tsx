import type { ReactNode, Ref, RefObject } from "react";
import type { View } from "react-native";

import { Action } from "../components/action";
import type { ActionIcon } from "../components/action";
import { SiteLink } from "../components/page-parts";

import { useBarLabels, useCompactBar } from "./bar-width";
import type { ViewerSlotName } from "./host";
import { useViewerSlotSource } from "./slot-source";

/**
 * A control that carries a cloud action, or More for the actions it groups,
 * and that the reader's focus can come back to. A handoff, a route
 * reconstruction or a change of the bar's composition can replace the element
 * an overlay was opened from, so the way back is the slot that carries the
 * opening action now, as the bar's placement says, rather than that element.
 */
export function Slot({
  name,
  slotRef,
  title,
  className,
  children,
}: {
  name: ViewerSlotName;
  slotRef?: RefObject<HTMLSpanElement | null>;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  const source = useViewerSlotSource();
  return (
    <span
      className={"fo-top-slot" + (className ? " " + className : "")}
      data-mkc-viewer-slot={name}
      data-mkc-viewer-source={source}
      ref={slotRef}
      title={title}
    >
      {children}
    </span>
  );
}

/**
 * The workspace and project the reader is inside, and the way to another: one
 * quiet Button labelled with the project, with the workspace as its muted
 * lead, so a press anywhere on the two opens the projects. The whole
 * `workspace / project` is its accessible name and tooltip.
 */
export function ProjectTrigger({
  workspace,
  project,
  open,
  onOpen,
  slotRef,
}: {
  workspace?: string;
  project: string;
  open: boolean;
  onOpen: () => void;
  slotRef?: RefObject<HTMLSpanElement | null>;
}) {
  const compact = useCompactBar();
  const lead = compact || !workspace ? undefined : workspace;
  const whole = lead === undefined ? project : lead + " / " + project;
  return (
    <Slot
      name="projects"
      slotRef={slotRef}
      className="fo-top-project"
      title={whole}
    >
      <span className="fo-top-variable-control">
        <Action
          label={project}
          lead={lead}
          accessibilityLabel={whole}
          tone="quiet"
          size="sm"
          chevron
          block
          singleLine
          expanded={open}
          hasPopup="dialog"
          onPress={onOpen}
          testID="viewer-project"
        />
      </span>
    </Slot>
  );
}

/**
 * The workspace and project for a reader who is not signed in: the trigger's
 * words in its place, as text, because that reader has no projects to switch
 * between. The compact bar draws neither.
 */
export function ProjectName({
  workspace,
  project,
}: {
  workspace?: string;
  project: string;
}) {
  const whole = workspace ? workspace + " / " + project : project;
  return (
    <Slot name="projects" className="fo-top-project" title={whole}>
      <span className="fo-canvas-project">
        {workspace && (
          <>
            <span className="fo-canvas-project-workspace">{workspace}</span>
            <span className="fo-canvas-project-slash">{" / "}</span>
          </>
        )}
        <span className="fo-canvas-project-name">{project}</span>
      </span>
    </Slot>
  );
}

/** The pull request this publication came from, on GitHub. */
export function PullRequestLink({ url }: { url: string }) {
  return <SiteLink href={url} label="GitHub" />;
}

/**
 * What a bar control does when pressed: open its overlay. While the route
 * reads the project, it opens nothing yet, so it is `waiting`: it keeps its
 * label and draws itself disabled, with no test handle, because the control
 * a test means is the one that opens something.
 */
export type BarPress =
  | {
      testID: string;
      onPress: () => void;
      open?: boolean;
      disabled?: boolean;
      slotRef?: RefObject<HTMLSpanElement | null>;
      waiting?: undefined;
    }
  | {
      waiting: true;
      testID?: undefined;
      onPress?: undefined;
      open?: undefined;
      disabled?: undefined;
      slotRef?: undefined;
    };

/**
 * A repeat action in the bar's trail, compact and on one line. Only Share can
 * spend the accent: while no overlay is open, its caller marks it `filled`,
 * and it is the screen's one filled action where the package's slots hold it,
 * because the package draws only a ready publication. The cloud's own bar
 * stands over a stage card, which owns that action, so there it keeps `tone`.
 * An action with a glyph draws its glyph alone where the bar has no room for
 * its label, and keeps its name and tooltip; it stays one control, so it
 * keeps its focus when the drawing changes.
 */
export function BarAction({
  label,
  testID,
  onPress,
  open,
  chevron,
  icon,
  disabled,
  slotRef,
  tone = "quiet",
  filled = false,
  popup = "dialog",
  slot,
  waiting,
  buttonRef,
}: BarPress & {
  label: string;
  chevron?: boolean;
  /** The glyph before the label, or instead of it, such as History's clock. */
  icon?: ActionIcon;
  tone?: "secondary" | "quiet";
  filled?: boolean;
  popup?: "dialog" | "menu";
  slot: ViewerSlotName;
  /** Takes the control, to which a menu that it opens returns focus. */
  buttonRef?: Ref<View>;
}) {
  const ready = useViewerSlotSource() === "package";
  const labels = useBarLabels();
  return (
    <Slot name={slot} slotRef={slotRef} title={label} className="fo-top-fixed">
      <span>
        <Action
          label={label}
          accessibilityLabel={label}
          tone={filled && ready ? "primary" : tone}
          size="sm"
          chevron={chevron}
          icon={icon}
          iconOnly={icon === undefined ? undefined : !labels}
          singleLine
          expanded={open}
          hasPopup={popup}
          disabled={waiting === true || disabled}
          onPress={onPress}
          testID={testID}
          buttonRef={buttonRef}
        />
      </span>
    </Slot>
  );
}

/**
 * The newest publication on this reference has arrived. The reader stays where
 * they are until they say otherwise, because moving a reader mid-read loses
 * their place.
 */
export function ViewLatest({ onOpen }: { onOpen: () => void }) {
  return (
    <Action
      label="View latest"
      tone="secondary"
      size="sm"
      onPress={onOpen}
      testID="view-latest"
    />
  );
}
