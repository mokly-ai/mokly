import "../../../../styles/product/agents-composer.css";
import { Input } from "../../../entries/design/input.mockup";
import { Segmented } from "../../../entries/design/segmented.mockup";
import {
  kindLabels,
  loginCopy,
  loginKinds,
} from "../../../fixtures/agent-logins";
import type {
  LoginAgent,
  LoginKind,
  LoginScope,
} from "../../../fixtures/agent-logins";
import { Action, ExternalLink, Pending } from "../page-parts";

import { agentPanes } from "./agents-pane";
import { SettingsModal } from "./settings-modal";

/**
 * The Connect modal over an Agents pane: the kinds of login that the pane
 * offers for the agent, and the form of the chosen kind. A member's pane
 * offers every kind, and the workspace's an API key or an own endpoint.
 */

/** Connect, which sends the form of the chosen kind. */
function ConnectAction() {
  return (
    <div>
      <Action
        instance="login-connect"
        label={loginCopy.connect}
        tone="primary"
        size="md"
      />
    </div>
  );
}

/** The form of one kind of login. */
function KindForm({
  agent,
  scope,
  kind,
}: {
  agent: LoginAgent;
  scope: LoginScope;
  kind: LoginKind;
}) {
  const copy = loginCopy;
  switch (kind) {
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
            type="password"
            placeholder={copy.subscription.placeholder}
          />
          <ConnectAction />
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
            type="password"
            placeholder={copy.apiKey.placeholder}
          />
          <ConnectAction />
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
            type="text"
            placeholder={copy.endpoint.addressPlaceholder}
          />
          <Input
            moklyInstance="login-endpoint-key"
            label={copy.endpoint.key}
            name="login-key"
            type="password"
            placeholder={copy.apiKey.placeholder}
          />
          <ConnectAction />
        </>
      );
    case "chatgpt":
      return (
        <>
          <p className="fo-copy">
            {copy.chatgpt.before}{" "}
            <a
              href={copy.chatgpt.page}
              target="_blank"
              rel="noopener noreferrer"
            >
              {copy.chatgpt.pageLabel}
            </a>
            {copy.chatgpt.after}
          </p>
          <code className="fo-agent-code">{copy.chatgpt.code}</code>
          <Pending label={copy.chatgpt.waiting}>
            {(name) => <p className="fo-copy">{name}</p>}
          </Pending>
        </>
      );
  }
}

/** The modal that connects one agent, with the chosen kind's form. */
export function ConnectModal({
  agent,
  scope,
  kind,
}: {
  agent: LoginAgent;
  scope: LoginScope;
  kind: LoginKind;
}) {
  const kinds: readonly LoginKind[] = loginKinds[scope][agent];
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
        />
      }
    >
      <div className="fo-form">
        <Segmented
          moklyInstance="login-kind"
          label={loginCopy.connectWith}
          value={kind}
          options={kinds.map((value) => ({ label: kindLabels[value], value }))}
        />
        <KindForm agent={agent} scope={scope} kind={kind} />
      </div>
    </SettingsModal>
  );
}
