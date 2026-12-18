import type { ReactNode, RefObject } from "react";

import { Action } from "../../components/action";
import { Icon } from "../../components/icons";
import type { CheckoutName, CheckoutShows } from "../../local/host-view";
import { AccountMenu } from "../account-menu";
import type { AccountActions, AccountReader } from "../account-menu";
import type { BarPlacement } from "../bar";
import { Slot } from "../chrome";
import { AccountTriggerWait } from "../chrome-wait";
import type { ViewerSlots } from "../host";
import type { LocalPanelId } from "../selection";

import { LocalGlyph } from "./local-glyphs";
import { LocalMoreMenu } from "./local-more";
import { CheckoutTrigger } from "./local-pill";

/**
 * Who the bar's end names: the reader's avatar while signed in, Sign in while
 * signed out, the avatar's waiting form while the session read runs, and no
 * identity when the session read fails.
 */
export type LocalIdentity =
  | { kind: "signed-in"; reader: AccountReader; actions: AccountActions }
  | { kind: "signed-out"; onSignIn: () => void }
  | { kind: "waiting" }
  | { kind: "none" };

/** The controls that carry a local action, to which focus returns. */
export interface LocalSlotRefs {
  projects: RefObject<HTMLSpanElement | null>;
  switcher: RefObject<HTMLSpanElement | null>;
  account: RefObject<HTMLSpanElement | null>;
  more: RefObject<HTMLSpanElement | null>;
}

/** What the local viewer hands the bar; every value comes from the bridge. */
export interface LocalSlotInput {
  repository: { name: string; folder: string };
  checkout: CheckoutName;
  shows: CheckoutShows;
  panel: LocalPanelId | undefined;
  identity: LocalIdentity;
  placement: BarPlacement;
  refs: LocalSlotRefs;
  menuOpen: boolean;
  moreOpen: boolean;
  accountOpen: boolean;
  onMoreOpen: (open: boolean) => void;
  onAccountOpen: (open: boolean) => void;
  onPanel: (panel: LocalPanelId) => void;
}

/**
 * The repository on the full bar, in the project trigger's place: the
 * folder's glyph, the repository's name and the switcher's chevron, as one
 * quiet Button that opens Repositories. Its name and its tooltip hold the
 * name and the folder.
 */
function RepositoryTrigger({ input }: { input: LocalSlotInput }) {
  const { name, folder } = input.repository;
  const whole = `${name}, ${folder}`;
  return (
    <Slot
      name="projects"
      slotRef={input.refs.projects}
      className="fo-top-project"
      title={folder}
    >
      <span className="fo-top-variable-control">
        <Action
          label={name}
          accessibilityLabel={whole}
          tone="quiet"
          size="sm"
          block
          singleLine
          expanded={input.panel === "repositories"}
          hasPopup="dialog"
          onPress={() => input.onPanel("repositories")}
          testID="local-repository"
          content={
            <span className="fo-canvas-pill-content">
              <LocalGlyph name="folder" size={14} />
              {name}
              <Icon name="switcher" size={14} />
            </span>
          }
        />
      </span>
    </Slot>
  );
}

/** Sign in, which opens the approval page in the browser. */
function SignInTrigger({
  onSignIn,
  slotRef,
}: {
  onSignIn: () => void;
  slotRef: RefObject<HTMLSpanElement | null>;
}) {
  return (
    <Slot name="account" slotRef={slotRef} className="fo-top-fixed">
      <span>
        <Action
          label="Sign in"
          tone="secondary"
          size="sm"
          icon="external"
          singleLine
          onPress={onSignIn}
          testID="local-sign-in"
        />
      </span>
    </Slot>
  );
}

/** The full bar's end: the identity that the session read gives. */
function identitySlot(input: LocalSlotInput): ReactNode {
  const { identity } = input;
  switch (identity.kind) {
    case "signed-in":
      return (
        <AccountMenu
          reader={identity.reader}
          open={input.accountOpen}
          another={input.menuOpen && !input.accountOpen}
          onOpenChange={input.onAccountOpen}
          actions={identity.actions}
          slotRef={input.refs.account}
        />
      );
    case "signed-out":
      return (
        <SignInTrigger
          onSignIn={identity.onSignIn}
          slotRef={input.refs.account}
        />
      );
    case "waiting":
      return <AccountTriggerWait />;
    case "none":
      return undefined;
  }
}

/**
 * Local mode's content in the bar's slots: the repository in the project
 * trigger's place, the checkout pill, and the identity, or More on the
 * compact bar. History, Share and New branch's + are left out, because a
 * checkout has no publication and its sessions start on the Agent tab.
 */
export function localSlots(input: LocalSlotInput): ViewerSlots {
  return {
    project: <RepositoryTrigger input={input} />,
    publication: (
      <Slot name="switcher" slotRef={input.refs.switcher}>
        <CheckoutTrigger
          checkout={input.checkout}
          shows={input.shows}
          open={input.panel === "switcher"}
          onOpen={() => input.onPanel("switcher")}
        />
      </Slot>
    ),
    account: identitySlot(input),
    more: <LocalMoreMenu input={input} />,
  };
}
