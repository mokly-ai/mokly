import type { FieldOwner } from "../../api/form-error";
import type { ApiReason } from "../../api/reasons";
import type {
  AgentLoginKind,
  LoginAgent,
  SetAgentLogin,
  SetWorkspaceAgentLogin,
  WorkspaceLoginKind,
} from "../../api/types";
import { Field } from "../../components/field";
import { ExternalLink } from "../../components/page-parts";

/**
 * The form of each kind of login that Connect sends, and the body that each
 * one sends. Each kind keeps its own values, so a reader who switches kinds
 * and back finds what they pasted, and no value crosses into a field that
 * means something else.
 */

/** What the reader pasted into each kind's form, by the fields of its body. */
export interface PastedLogins {
  subscription: { token: string };
  "api-key": { apiKey: string };
  endpoint: { url: string; apiKey: string };
}

/** Every form empty, as the modal opens. */
export const nothingPasted: PastedLogins = {
  subscription: { token: "" },
  "api-key": { apiKey: "" },
  endpoint: { url: "", apiKey: "" },
};

/**
 * One whitespace character, the one rule for every field of the form. The
 * `\s` class matches every Unicode whitespace character and the byte order
 * mark, except the next-line character U+0085, so the rule adds it.
 */
const whitespace = String.raw`[\s\u0085]`;

/** Every whitespace character of a value. */
const everyWhitespace = new RegExp(whitespace, "g");

/** The whitespace at the start and at the end of a value. */
const endWhitespace = new RegExp(`^${whitespace}+|${whitespace}+$`, "g");

/**
 * A pasted token or key without any whitespace. A token or a key holds
 * visible ASCII characters only, and a copy can carry whitespace inside the
 * value: a line break with spaces where a terminal wrapped a long token, or
 * a no-break space.
 */
function withoutWhitespace(value: string): string {
  return value.replace(everyWhitespace, "");
}

/** A pasted address without the whitespace around it. */
function trimmed(value: string): string {
  return value.replace(endWhitespace, "");
}

/**
 * Whether every field of one kind's form holds something to send: a
 * character that is not whitespace.
 */
export function filled(kind: AgentLoginKind, pasted: PastedLogins): boolean {
  return Object.values(pasted[kind]).every(
    (value) => withoutWhitespace(value).length > 0,
  );
}

/**
 * Where a refused value's cause stands. The subscription and API key forms
 * have one field, which the cause names. The API does not say which value of
 * an own endpoint it refused, so that cause stands above Connect.
 */
export const fieldOwners = {
  subscription: { "validation-failed": "token" },
  "api-key": { "validation-failed": "key" },
  endpoint: {},
} as const satisfies Record<
  AgentLoginKind,
  Partial<Record<ApiReason, FieldOwner>>
>;

/**
 * The workspace login that one kind's form sends. A pasted key loses all its
 * whitespace, and an address only the whitespace around it, which a copy
 * often carries.
 */
export function workspaceLogin(
  kind: WorkspaceLoginKind,
  pasted: PastedLogins,
): SetWorkspaceAgentLogin {
  if (kind === "api-key") {
    return { kind, apiKey: withoutWhitespace(pasted["api-key"].apiKey) };
  }
  return {
    kind,
    url: trimmed(pasted.endpoint.url),
    apiKey: withoutWhitespace(pasted.endpoint.apiKey),
  };
}

/** The member's own login that one kind's form sends. */
export function accountLogin(
  kind: AgentLoginKind,
  pasted: PastedLogins,
): SetAgentLogin {
  return kind === "subscription"
    ? { kind, token: withoutWhitespace(pasted.subscription.token) }
    : workspaceLogin(kind, pasted);
}

/**
 * The provider of each agent, as `agent-logins.md` ("Kinds Of Login") names
 * it: whose account an API key belongs to, the page that makes one, and the
 * API that an own endpoint serves.
 */
const providers = {
  claude: {
    account: "Anthropic",
    keys: "https://console.anthropic.com/settings/keys",
    api: "the Anthropic Messages API",
  },
  codex: {
    account: "OpenAI",
    keys: "https://platform.openai.com/api-keys",
    api: "the OpenAI Responses API",
  },
} as const satisfies Record<
  LoginAgent,
  { account: string; keys: string; api: string }
>;

/**
 * The form of one kind of login of one agent: what to paste, and where.
 * `whose` names the account an API key belongs to, "your" or the
 * workspace's, and the agent names its provider. While Connect's
 * write runs, every field waits disabled with its value in it, and a value
 * that Mokly refused keeps its place, with the cause on the field that the
 * form gives it.
 */
export function KindForm({
  agent,
  kind,
  whose,
  pasted,
  onPaste,
  disabled,
  error,
  autoFocus,
}: {
  agent: LoginAgent;
  kind: AgentLoginKind;
  whose: string;
  pasted: PastedLogins;
  onPaste: (next: PastedLogins) => void;
  disabled: boolean;
  /** The cause a refused value puts on the field that holds it. */
  error: (field: string) => string | undefined;
  /** Whether the form's first field takes the focus as it appears. */
  autoFocus: boolean;
}) {
  const provider = providers[agent];
  switch (kind) {
    case "subscription":
      return (
        <>
          <p className="fo-copy">
            Run <code>claude setup-token</code> on your computer, then paste the
            token that it prints.
          </p>
          <Field
            label="Subscription token"
            name="agent-login-token"
            type="secret"
            value={pasted.subscription.token}
            onChange={(token) =>
              onPaste({ ...pasted, subscription: { token } })
            }
            placeholder="Paste the token"
            disabled={disabled}
            error={error("token")}
            autoFocus={autoFocus}
          />
        </>
      );
    case "api-key":
      return (
        <>
          <p className="fo-copy">
            {"Paste an API key of " +
              whose +
              " " +
              provider.account +
              " account."}
          </p>
          <ExternalLink
            to={provider.keys}
            label={"Make one on " + provider.account}
            newTab
          />
          <Field
            label={provider.account + " API key"}
            name="agent-login-key"
            type="secret"
            value={pasted["api-key"].apiKey}
            onChange={(apiKey) => onPaste({ ...pasted, "api-key": { apiKey } })}
            placeholder="Paste the key"
            disabled={disabled}
            error={error("key")}
            autoFocus={autoFocus}
          />
        </>
      );
    case "endpoint":
      return (
        <>
          <p className="fo-copy">
            {"An address that serves " + provider.api + "."}
          </p>
          <Field
            label="Address"
            name="agent-login-address"
            type="identifier"
            value={pasted.endpoint.url}
            onChange={(url) =>
              onPaste({ ...pasted, endpoint: { ...pasted.endpoint, url } })
            }
            placeholder="https://gateway.example.com"
            disabled={disabled}
            autoFocus={autoFocus}
          />
          <Field
            label="Key"
            name="agent-login-endpoint-key"
            type="secret"
            value={pasted.endpoint.apiKey}
            onChange={(apiKey) =>
              onPaste({ ...pasted, endpoint: { ...pasted.endpoint, apiKey } })
            }
            placeholder="Paste the key"
            disabled={disabled}
          />
        </>
      );
  }
}
