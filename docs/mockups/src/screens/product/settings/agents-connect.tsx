import { Input } from "../../../entries/design/input.mockup";
import { Segmented } from "../../../entries/design/segmented.mockup";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import {
  kindLabels,
  loginCopy,
  loginKinds,
  pastedToken,
} from "../../../fixtures/agent-logins";
import type {
  LoginAgent,
  LoginKind,
  LoginScope,
} from "../../../fixtures/agent-logins";
import { causes, failureReference } from "../../../fixtures/product-states";
import { Action, ExternalLink } from "../page-parts";

import { agentPanes } from "./agents-pane";
import { SettingsModal } from "./settings-modal";

/**
 * The Connect modal over an Agents pane: the kinds of login that the pane
 * offers for the agent, and the form of the chosen kind. A member's pane
 * offers a Claude subscription token, an API key or an own endpoint, and the
 * workspace's an API key or an own endpoint. Both panes offer Codex an API
 * key or an own endpoint. Every kind sends its form with the same Connect,
 * for every agent, so Connect's write is drawn once, on the subscription's.
 */

/** Connect's write: while it runs, or after Mokly refused it. */
export type ConnectWrite = "connecting" | "refused";

/**
 * The form that the modal draws: any kind at rest, or the subscription's
 * with Connect's write.
 */
export type ConnectForm =
  | { kind: LoginKind; write?: undefined }
  | { kind: "subscription"; write: ConnectWrite };

/**
 * Connect, which sends the form of the chosen kind. While its write runs, it
 * says what it does and refuses a second press. A refusal while Mokly was
 * busy can succeed on the same request, so the cause stands above Connect,
 * which reads the way back, and the reference beneath it, as a refused save
 * does.
 */
function ConnectAction({
  agent,
  write,
}: {
  agent: LoginAgent;
  write?: ConnectWrite;
}) {
  const connecting = write === "connecting";
  const control = (
    <Action
      instance="login-connect"
      label={
        connecting
          ? loginCopy.connecting
          : write === "refused"
            ? "Try again"
            : loginCopy.connect
      }
      tone="primary"
      size="md"
      busy={connecting ? loginCopy.connectingHeard(agent) : undefined}
    />
  );
  return write === "refused" ? (
    <WriteFailure
      moklyInstance="login-connect-failure"
      cause={causes.busy}
      reference={failureReference}
      control={control}
    />
  ) : (
    <div>{control}</div>
  );
}

/** The form of one kind of login. */
function KindForm({
  agent,
  scope,
  form,
}: {
  agent: LoginAgent;
  scope: LoginScope;
  form: ConnectForm;
}) {
  const copy = loginCopy;
  switch (form.kind) {
    case "subscription":
      return (
        <>
          <p className="fo-copy">
            {copy.subscription.before} <code>{copy.subscription.command}</code>{" "}
            {copy.subscription.after}
          </p>
          <Input
            moklyInstance="login-token"
            label={copy.subscription.label}
            name="login-token"
            type="secret"
            placeholder={copy.subscription.placeholder}
            // The pasted token stays in its field while Connect runs, held
            // still, and after a refusal, which was not about the token. The
            // registered input refuses an `undefined` prop, so a form at rest
            // leaves both props out.
            {...(form.write === undefined ? {} : { value: pastedToken })}
            {...(form.write === "connecting" ? { disabled: true } : {})}
          />
          <ConnectAction agent={agent} write={form.write} />
        </>
      );
    case "api-key":
      return (
        <>
          <p className="fo-copy">{copy.apiKey.text(agent, scope)}</p>
          <ExternalLink
            to={copy.apiKey.page(agent)}
            label={copy.apiKey.link(agent)}
          />
          <Input
            moklyInstance="login-key"
            label={copy.apiKey.label(agent)}
            name="login-key"
            type="secret"
            placeholder={copy.apiKey.placeholder}
          />
          <ConnectAction agent={agent} />
        </>
      );
    case "endpoint":
      return (
        <>
          <p className="fo-copy">{copy.endpoint.text(agent)}</p>
          <Input
            moklyInstance="login-address"
            label={copy.endpoint.address}
            name="login-address"
            type="identifier"
            placeholder={copy.endpoint.addressPlaceholder}
          />
          <Input
            moklyInstance="login-endpoint-key"
            label={copy.endpoint.key}
            name="login-key"
            type="secret"
            placeholder={copy.apiKey.placeholder}
          />
          <ConnectAction agent={agent} />
        </>
      );
  }
}

/**
 * The modal that connects one agent, with the chosen kind's form. While
 * Connect runs, the modal holds still: the kinds and Cancel wait disabled,
 * so nothing changes the form or drops the write already sent.
 */
export function ConnectModal({
  agent,
  scope,
  form,
}: {
  agent: LoginAgent;
  scope: LoginScope;
  form: ConnectForm;
}) {
  const kinds: readonly LoginKind[] = loginKinds[scope][agent];
  const connecting = form.write === "connecting";
  return (
    <SettingsModal
      title={loginCopy.title(agent)}
      instance={"login-connect-" + scope}
      actions={
        <Action
          label="Cancel"
          tone="quiet"
          size="sm"
          to={"product/settings/" + agentPanes[scope].id}
          disabled={connecting}
        />
      }
    >
      <div className="fo-form">
        <Segmented
          moklyInstance="login-kind"
          label={loginCopy.connectWith}
          value={form.kind}
          options={kinds.map((value) => ({ label: kindLabels[value], value }))}
          // The registered control refuses an `undefined` prop, so a form
          // at rest leaves `disabled` out.
          {...(connecting ? { disabled: true } : {})}
        />
        <KindForm agent={agent} scope={scope} form={form} />
      </div>
    </SettingsModal>
  );
}
