import type { Viewport } from "@mokly/mokly";

import { Input } from "../../../entries/design/input.mockup";
import { Switch } from "../../../entries/design/switch.mockup";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { token } from "../../../fixtures/product";
import {
  causes,
  exampleToken,
  fieldRefusals,
} from "../../../fixtures/product-states";
import { Action } from "../page-parts";

import { SettingsModal } from "./settings-modal";
import { TokensPane } from "./tokens-pane";

/**
 * The modal asks for the token's name, and whether the token writes the
 * shared cache. The switch starts off, so a token gets that right only when
 * the reader turns it on. That right names one branch, so its branch field
 * shows only while the switch is on. The field starts with the repository's
 * default branch, and the branch cannot change once the token exists. The one
 * line under the field says where such a token belongs. The same modal reveals
 * the secret once the token exists, because the reader is still in the
 * operation they started.
 */
function CreateModal({
  working = false,
  refused = false,
  sharedCache = false,
}: {
  working?: boolean;
  refused?: boolean;
  /** Whether the reader turned on Write the shared cache. */
  sharedCache?: boolean;
}) {
  return (
    <SettingsModal
      title="Create a token"
      instance="token-create"
      actions={
        <Action
          label="Cancel"
          tone="quiet"
          size="sm"
          to="product/settings/tokens"
        />
      }
    >
      <div className="fo-form">
        <Input
          moklyInstance="token-name"
          label="Token name"
          name="token-name"
          type="text"
          value={working ? token.name : ""}
          placeholder={token.name}
          disabled={working}
          // The registered input refuses an `undefined` value, so a name
          // that was not refused leaves the prop out.
          {...(refused ? { error: fieldRefusals.tokenName } : {})}
        />
        <Switch
          moklyInstance="token-shared-cache"
          label="Write the shared cache"
          value={sharedCache}
          disabled={working}
        />
        {sharedCache && (
          <Input
            moklyInstance="token-branch"
            label="Branch"
            name="token-branch"
            type="identifier"
            value={token.sharedCacheBranch}
            helper="Keep this token in a secret only this branch can read, such as a GitHub environment secret."
            disabled={working}
          />
        )}
        <div>
          <Action
            label={working ? "Creating…" : "Create token"}
            tone="primary"
            size="md"
            icon="start"
            busy={working ? "Creating token" : undefined}
          />
        </div>
      </div>
    </SettingsModal>
  );
}

/** The one render of the secret, and the only chance to take it. */
function RevealModal({ copied }: { copied: boolean }) {
  const copy = <Action label="Copy token" tone="primary" size="md" />;
  return (
    <SettingsModal
      title="Save your token"
      description="Copy it now. You can view this secret only once."
      instance="token-reveal"
    >
      <div className="fo-note">
        <div className="fo-note-head">
          <span className="fo-note-title">{token.name}</span>
        </div>
        <code className="fo-secret">{exampleToken}</code>
        {copied ? (
          <div>{copy}</div>
        ) : (
          <WriteFailure
            moklyInstance="copy-token-failure"
            cause={causes.clipboard}
            control={copy}
          />
        )}
      </div>
      <div className="fo-panel-foot">
        <Action
          label="Done"
          tone="quiet"
          size="md"
          to="product/settings/tokens"
        />
      </div>
    </SettingsModal>
  );
}

/**
 * The modal as the pane opens it: an empty name, and Write the shared cache
 * off, so no branch field shows.
 */
export function SettingsTokensCreateScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <TokensPane
      viewport={viewport}
      state="default"
      screen="product/settings/tokens/create"
      modal={<CreateModal />}
    />
  );
}

/**
 * The write in flight for a token that writes the shared cache: its control
 * says what it is doing and refuses a second press, and the name, the switch
 * and the branch that it sends wait disabled.
 */
export function SettingsTokensCreateLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <TokensPane
      viewport={viewport}
      state="default"
      screen="product/settings/tokens/create/loading"
      modal={<CreateModal working sharedCache />}
    />
  );
}

/**
 * A name the reader can only answer by editing belongs on the field. This
 * reader turned on Write the shared cache, so the branch field and its line
 * show, and every field stays editable.
 */
export function SettingsTokensCreateErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <TokensPane
      viewport={viewport}
      state="default"
      screen="product/settings/tokens/create/error"
      modal={<CreateModal refused sharedCache />}
    />
  );
}

export function SettingsTokensRevealScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <TokensPane
      viewport={viewport}
      state="default"
      screen="product/settings/tokens/create/reveal"
      modal={<RevealModal copied />}
    />
  );
}

/**
 * The reveal in a browser that would not take the secret. Mokly answered no
 * request here, so there is no reference to quote and the reader is told how
 * to copy it by hand.
 */
export function SettingsTokensCopyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <TokensPane
      viewport={viewport}
      state="default"
      screen="product/settings/tokens/create/copy"
      modal={<RevealModal copied={false} />}
    />
  );
}
