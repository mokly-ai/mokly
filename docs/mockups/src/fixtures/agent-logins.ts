import { sample } from "./product";

/**
 * The model logins that the settings panes show, for Claude, the one agent
 * of v1 sessions. A member's Agents pane offers a Claude subscription token,
 * an API key or an own endpoint, and the workspace's offers an API key or an
 * own endpoint, because a subscription is for one person. `loginKinds` holds
 * which kinds each pane offers, so a change to that choice changes this
 * object alone.
 */
export const loginKinds = {
  personal: {
    Claude: ["subscription", "api-key", "endpoint"],
  },
  workspace: {
    Claude: ["api-key", "endpoint"],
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
  personal: { Claude: "subscription" },
  workspace: { Claude: "api-key" },
};

/** The provider of each agent, whose account an API key belongs to. */
const providers = {
  Claude: {
    account: "Anthropic",
    keys: "https://console.anthropic.com/settings/keys",
    api: "the Anthropic Messages API",
  },
} as const satisfies Record<LoginAgent, unknown>;

/** The words of the Agents panes and of their Connect modals. */
export const loginCopy = {
  section: "Logins",
  intro: {
    personal: "Your sessions use these first.",
    workspace:
      "Members without a login of their own use these, then Mokly credits.",
  },
  notConnected: "Not connected",
  /** The badge of a login that the provider refused, which turns skip. */
  refused: "Stopped working",
  connect: "Connect",
  connectWith: "Connect with",
  replace: "Replace",
  /** Replace's name on a refused login's row, which names the agent. */
  replaceName: (agent: LoginAgent) => "Replace " + agent,
  remove: "Remove",
  loading: "Loading logins",
  readFailed: "Logins couldn’t load",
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
      (scope === "personal" ? "your" : sample.workspace + "’s") +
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
