import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { MenuSheet } from "../../../components/responsive-menu";
import type { ScreenState } from "../../../fixtures/product-states";
import { failureReference, membership } from "../../../fixtures/product-states";
import { Action, Pending, Section, StateMessage } from "../page-parts";

import { listed, memberMenu, People, readerAlone } from "./members-rows";
import type { ListedPerson } from "./members-rows";
import { SettingsSurface } from "./surface";

/** The pane's own drawing, which its modals return to. */
export const membersPath = "product/settings/members";

/**
 * The pane's one list under its heading, with Invite, which opens the invite
 * modal. While the list is read, the heading and Invite, whose label is known,
 * keep their places, and Invite waits disabled.
 */
function PeopleSection({
  people,
  opened,
  waiting = false,
}: {
  people: readonly ListedPerson[];
  opened?: ListedPerson;
  waiting?: boolean;
}) {
  return (
    <div className="fo-stack">
      <Section
        title="People"
        action={
          <Action
            label="Invite"
            size="sm"
            icon="start"
            to={waiting ? undefined : membersPath + "/invite"}
            disabled={waiting}
          />
        }
      >
        <People people={people} opened={opened} waiting={waiting} />
      </Section>
    </div>
  );
}

/**
 * The Members pane: everyone in the workspace and every pending invitation in
 * one list. Inviting, changing a role, removing someone and revoking an
 * invitation each ask in a modal over the pane, so the list keeps its place.
 * On mobile a row's open menu is a sheet over the whole layer, so it takes the
 * same modal slot.
 */
export function MembersPane({
  state,
  viewport,
  menuOpen = false,
  modal,
  screen,
  scopeLoading = false,
}: {
  state: ScreenState;
  viewport: Viewport;
  /** Whether the managed person's row menu is open. */
  menuOpen?: boolean;
  /** A question the pane asked over itself, drawn above the frame. */
  modal?: ReactNode;
  screen?: string;
  /** The pane was asked for by its address while the settings scope loads. */
  scopeLoading?: boolean;
}) {
  const opened = menuOpen ? membership.managed : undefined;
  const sheet =
    opened && viewport === "mobile" ? memberMenu(opened) : undefined;
  return (
    <SettingsSurface
      pane="members"
      state={state}
      screen={screen}
      modal={sheet ? <MenuSheet {...sheet} /> : modal}
      viewport={viewport}
      title="Members"
    >
      {scopeLoading ? (
        <Pending label="Loading settings" labelMode="screen-reader-only">
          <PeopleSection people={[]} waiting />
        </Pending>
      ) : state === "loading" ? (
        <Pending label="Loading members" labelMode="screen-reader-only">
          <PeopleSection people={[]} waiting />
        </Pending>
      ) : state === "error" ? (
        <StateMessage
          title="Members couldn’t load"
          error
          reference={failureReference}
          action={
            <Action
              label="Try again"
              to={membersPath}
              tone="primary"
              size="md"
              icon="retry"
            />
          }
        />
      ) : (
        <PeopleSection
          people={state === "empty" ? readerAlone : listed}
          opened={opened}
        />
      )}
    </SettingsSurface>
  );
}

export function SettingsMembersScreen({ viewport }: { viewport: Viewport }) {
  return <MembersPane viewport={viewport} state="default" />;
}

/** The reader alone: their own row and Invite, with no invitation. */
export function SettingsMembersEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <MembersPane viewport={viewport} state="empty" />;
}

export function SettingsMembersLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <MembersPane viewport={viewport} state="loading" />;
}

export function SettingsMembersErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <MembersPane viewport={viewport} state="error" />;
}

/**
 * Alex's row menu, open: a popover under the trigger on desktop and a sheet
 * over the layer on mobile.
 */
export function SettingsMembersMenuScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <MembersPane
      viewport={viewport}
      state="default"
      menuOpen
      screen={membersPath + "/menu"}
    />
  );
}

/**
 * The pane asked for by its address while the settings scope loads: the rail
 * draws the sections that the address's scope gives an owner, and the pane
 * draws its own wait, which names the scope read alone.
 */
export function SettingsMembersScopeLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <MembersPane
      viewport={viewport}
      state="loading"
      scopeLoading
      screen={membersPath + "/scope-loading"}
    />
  );
}
