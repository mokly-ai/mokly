import type { Viewport } from "@mokly/mokly";

import { ContentList } from "../../../entries/content/content-list.mockup";
import type { ScreenState } from "../../../fixtures/product-states";
import { failureReference } from "../../../fixtures/product-states";
import { MacWindowLinks } from "../mac-window";
import { Action, Pending, Section, StateMessage } from "../page-parts";

import { paneScreenPath, panes, sections, workspacePanes } from "./panes";
import type { PaneId } from "./panes";
import { SettingsSurface } from "./surface";

/**
 * Every section and the panes under it. While the settings scope loads, the
 * index draws the sections that the address's scope gives an owner, as the
 * rail beside it does: every pane's name and summary are known, so they stay
 * text, and only where each row leads waits, because its address needs the
 * scope's workspace and project.
 */
function SectionIndex({
  waiting = false,
  accountOnly = false,
  hidden = [],
}: {
  waiting?: boolean;
  accountOnly?: boolean;
  /** The panes that the reader cannot reach. */
  hidden?: readonly PaneId[];
}) {
  const listed = panes.filter((pane) => !hidden.includes(pane.id));
  const visibleSections = accountOnly
    ? ["You"]
    : sections.filter((section) =>
        listed.some((pane) => pane.section === section),
      );
  return (
    <div className="fo-stack">
      {visibleSections.map((section) => (
        <Section title={section} key={section}>
          <div className="fo-panel">
            <ContentList
              moklyInstance={"settings-section-" + section.toLowerCase()}
              label={section + " settings"}
              rows={listed
                .filter((pane) => pane.section === section)
                .map((pane) => ({
                  id: pane.id,
                  title: pane.title,
                  detail: pane.summary,
                  ...(waiting
                    ? { waiting: true }
                    : { to: paneScreenPath(pane.id) }),
                }))}
            />
          </div>
        </Section>
      ))}
    </div>
  );
}

function SectionsPane({
  state,
  viewport,
  screen,
  macApp,
  hidden = [],
}: {
  state: ScreenState;
  viewport: Viewport;
  screen?: string;
  /** The panes that the reader cannot reach, which no list names. */
  hidden?: readonly PaneId[];
  /** Whether the page draws the Mac app window around settings. */
  macApp?: boolean;
}) {
  return (
    <SettingsSurface
      pane="sections"
      state={state}
      viewport={viewport}
      title="Settings"
      screen={screen}
      macApp={macApp}
      hidden={hidden}
    >
      {state === "loading" ? (
        <Pending label="Loading settings" labelMode="screen-reader-only">
          <SectionIndex waiting />
        </Pending>
      ) : state === "error" ? (
        <StateMessage
          title="Settings couldn’t load"
          error
          reference={failureReference}
          action={
            <Action
              label="Try again"
              to="app/settings/sections"
              tone="primary"
              size="md"
              icon="retry"
            />
          }
        />
      ) : state === "empty" ? (
        <div className="fo-stack">
          <SectionIndex accountOnly />
          <StateMessage
            title="Create your first workspace"
            icon="workspace"
            action={
              <Action
                label="Create workspace"
                to="app/account/create-workspace"
                tone="primary"
                size="md"
              />
            }
          >
            Workspace and project settings appear once you have one.
          </StateMessage>
        </div>
      ) : (
        <SectionIndex hidden={hidden} />
      )}
    </SettingsSurface>
  );
}

export function SettingsSectionsScreen({ viewport }: { viewport: Viewport }) {
  return <SectionsPane viewport={viewport} state="default" />;
}

export function SettingsSectionsEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SectionsPane viewport={viewport} state="empty" />;
}

export function SettingsSectionsLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SectionsPane viewport={viewport} state="loading" />;
}

export function SettingsSectionsErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <SectionsPane viewport={viewport} state="error" />;
}

/**
 * The index that a guest of one project opens over it. The guest belongs to no
 * workspace, so the rail and the index leave its section out, and the project
 * that the guest opened settings over keeps its own.
 */
export function SettingsSectionsGuestScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <SectionsPane
      viewport={viewport}
      state="default"
      screen="app/settings/sections/guest"
      hidden={workspacePanes}
    />
  );
}

const macAppPath = "app/settings/sections/mac-app";

/**
 * Settings in the Mac app. A wide window opens the dialog over the stage, and
 * the window buttons stay above its backdrop, because macOS draws them above
 * the page. A narrow window opens the full-screen layer, whose bar starts after
 * the buttons.
 */
export function SettingsSectionsMacAppScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <>
      <SectionsPane
        viewport={viewport}
        state="default"
        screen={macAppPath}
        macApp
      />
      <MacWindowLinks current={macAppPath} />
    </>
  );
}
