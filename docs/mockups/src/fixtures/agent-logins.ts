import { sample } from "./product";

/**
 * The model logins that the settings panes show, for Claude and Codex, the
 * agents of sessions. A member's Agents pane offers a Claude subscription
 * token, an API key or an own endpoint, and the workspace's offers an API key
 * or an own endpoint, because a subscription is for one person. Codex offers
 * an API key or an own endpoint in both panes, because Mokly offers no
 * ChatGPT sign-in yet. `loginKinds` holds which kinds each pane offers, so a
 * change to that choice changes this object alone.
 */
export const loginKinds = {
  personal: {
    Claude: ["subscription", "api-key", "endpoint"],
    Codex: ["api-key", "endpoint"],
  },
  workspace: {
    Claude: ["api-key", "endpoint"],
    Codex: ["api-key", "endpoint"],
  },
} as const;

/** Whose logins a pane shows: the member's own, or the workspace's. */
export type LoginScope = keyof typeof loginKinds;

/** The agents that a login connects, in the order the panes list them. */
export type LoginAgent = keyof (typeof loginKinds)["personal"];

/** One kind of login. */
export type LoginKind = (typeof loginKinds)[LoginScope][LoginAgent][number];

/** What each kind of login is called, which is all that a pane shows of it. */
export const kindLabels: Readonly<Record<LoginKind, string>> = {
  subscription: "Subscription",
  "api-key": "API key",
  endpoint: "Own endpoint",
};

/** The logins that the drawings show connected, by whose they are. */
export const connectedLogins: Readonly<
  Record<LoginScope, Partial<Record<LoginAgent, LoginKind>>>
> = {
  personal: { Claude: "subscription", Codex: "api-key" },
  workspace: { Claude: "api-key", Codex: "endpoint" },
};

/**
 * What the reader pasted into the Connect modal before pressing Connect, which
 * the drawings of its write keep in the field: visibly not a credential.
 */
export const pastedToken = "mockup-token-not-a-credential";

/** The provider of each agent, whose account an API key belongs to. */
const providers = {
  Claude: {
    account: "Anthropic",
    keys: "https://console.anthropic.com/settings/keys",
    api: "the Anthropic Messages API",
  },
  Codex: {
    account: "OpenAI",
    keys: "https://platform.openai.com/api-keys",
    api: "the OpenAI Responses API",
  },
} as const satisfies Record<LoginAgent, unknown>;

/** Whose logins a pane holds, as its words name the owner. */
function whose(scope: LoginScope): string {
  return scope === "personal" ? "your" : sample.workspace + "’s";
}

/** The words of the Agents panes, of their Connect modals and of Remove. */
export const loginCopy = {
  section: "Logins",
  intro: {
    personal: "Your sessions use these first.",
    workspace: "Members without a login of their own use these.",
  },
  notConnected: "Not connected",
  /** The badge of a login that the provider refused, which turns skip. */
  refused: "Stopped working",
  connect: "Connect",
  /** Connect's working word, and what screen readers hear while it runs. */
  connecting: "Connecting…",
  connectingHeard: (agent: LoginAgent) => "Connecting " + agent,
  connectWith: "Connect with",
  replace: "Replace",
  /** Replace's name on a refused login's row, which names the agent. */
  replaceName: (agent: LoginAgent) => "Replace " + agent,
  remove: "Remove",
  /**
   * Remove's question, over the row of the login that it removes, and the
   * one consequence that the reader agrees to. The line names no login that
   * serves next, because the copy contract narrates no fallback.
   */
  removeTitle: (agent: LoginAgent, scope: LoginScope) =>
    "Remove " + whose(scope) + " " + agent + " login?",
  removeLine: "Turns that run on it stop.",
  /** Remove's working word, and what screen readers hear while it runs. */
  removing: "Removing…",
  removingHeard: (agent: LoginAgent) => "Removing " + agent + " login",
  /**
   * A pane's one wait and its one failed read. The personal pane reads its
   * logins, the favourites and the model list together.
   */
  loading: "Loading agents",
  readFailed: "Agents couldn’t load",
  /**
   * What a pane says where its logins would be, on a deployment without the
   * key that seals logins: nothing failed, so it offers no Try again.
   */
  opensSoon: "Logins open soon.",
  title: (agent: LoginAgent) => "Connect " + agent,
  subscription: {
    before: "Run",
    command: "claude setup-token",
    after: "on your computer, then paste the token that it prints.",
    label: "Subscription token",
    placeholder: "Paste the token",
  },
  apiKey: {
    text: (agent: LoginAgent, scope: LoginScope) =>
      "Paste an API key of " +
      whose(scope) +
      " " +
      providers[agent].account +
      " account.",
    link: (agent: LoginAgent) => "Make one on " + providers[agent].account,
    page: (agent: LoginAgent) => providers[agent].keys,
    label: (agent: LoginAgent) => providers[agent].account + " API key",
    placeholder: "Paste the key",
  },
  endpoint: {
    text: (agent: LoginAgent) =>
      "An address that serves " + providers[agent].api + ".",
    address: "Address",
    addressPlaceholder: "https://gateway.example.com",
    key: "Key",
  },
} as const;
