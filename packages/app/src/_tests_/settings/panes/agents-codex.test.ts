import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { createElement } from "react";
import type { ReactElement } from "react";

import type { AgentLogin, User, Workspace } from "../../../api/types";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import {
  agentRequests,
  answerConfiguration,
  configuration,
} from "../../data/agent-fixtures";

/*
 * Connect on each agent's row of each Agents pane, in a DOM, through the real
 * API client, whose answers `agentRequests` gives: the modal names the row's
 * agent, offers the kinds of login that the pane offers for it with the
 * words of its provider, and sends the login to that agent's route. Expo
 * Router resolves to the press doubles.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    return next(specifier, context);
  },
});

const user: User = {
  id: "01994f10-0000-7000-8000-000000000061",
  name: "Cal",
  email: "cal@example.com",
  githubConnected: false,
  githubTokenUsable: false,
};

const workspace: Workspace = {
  id: "01994f10-0000-7000-8000-000000000062",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "team",
  githubInstallationState: "absent",
  version: 1,
};

/** One answer of a list of logins. */
const page = (...items: AgentLogin[]) =>
  Response.json({ items, nextCursor: null });

/** Let the reads and the writes that a change started answer. */
async function settle(change: () => void = () => undefined): Promise<void> {
  await act(async () => {
    change();
    await setImmediate();
    await setImmediate();
  });
}

/** Draw one pane, whose read of the logins the test answers. */
async function drawn(pane: () => Promise<ReactElement>): Promise<void> {
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ConfigurationProvider, {
        children: await pane(),
      }),
    }),
  );
  await settle();
}

async function personal(): Promise<ReactElement> {
  const { AgentsPane } = await import("../../../settings/panes/agents-pane");
  return createElement(AgentsPane, { user });
}

async function shared(): Promise<ReactElement> {
  const { WorkspaceAgentsPane } =
    await import("../../../settings/panes/workspace-agents-pane");
  return createElement(WorkspaceAgentsPane, { workspace });
}

/** Open Connect on one agent's row, and say what its modal offers. */
function openConnect(agent: "Claude" | "Codex") {
  fireEvent.click(screen.getByRole("button", { name: "Connect " + agent }));
  const modal = screen.getByTestId("connect-agent-login-modal");
  return {
    modal,
    title: within(modal).queryAllByText("Connect " + agent).length > 0,
    kinds: within(modal)
      .getAllByRole("radio")
      .map((kind) => kind.getAttribute("aria-label") ?? kind.textContent),
  };
}

test("each pane lists Claude, then Codex, and Connect Codex offers an API key and an own endpoint, in the words of OpenAI", async (t) => {
  answerConfiguration(t, configuration({ branchSandboxes: false }));
  agentRequests(t, page(), page());
  for (const pane of [personal, shared]) {
    await drawn(pane);
    assert.deepEqual(
      [...document.querySelectorAll(".fo-note-title")].map(
        (title) => title.textContent,
      ),
      ["Claude", "Codex"],
    );
    const { modal, title, kinds } = openConnect("Codex");
    assert.deepEqual(
      { title, kinds },
      {
        title: true,
        kinds: ["API key", "Own endpoint"],
      },
    );
    const link = within(modal).getByRole("link", {
      name: /Make one on OpenAI/,
    });
    assert.deepEqual(
      {
        line: within(modal).queryByText(/OpenAI account\.$/)?.textContent,
        link: link.getAttribute("href"),
        field: within(modal).queryByLabelText("OpenAI API key") !== null,
      },
      {
        line:
          pane === personal
            ? "Paste an API key of your OpenAI account."
            : "Paste an API key of Acme’s OpenAI account.",
        link: "https://platform.openai.com/api-keys",
        field: true,
      },
    );
    fireEvent.click(within(modal).getByRole("radio", { name: "Own endpoint" }));
    assert.ok(
      within(modal).queryByText(
        "An address that serves the OpenAI Responses API.",
      ),
    );
    cleanup();
  }
});

test("Connect Claude on the member's own pane still offers a subscription token first, and its API key form names Anthropic", async (t) => {
  answerConfiguration(t, configuration({ branchSandboxes: false }));
  agentRequests(t, page());
  await drawn(personal);
  const { modal, kinds } = openConnect("Claude");
  assert.deepEqual(kinds, ["Subscription", "API key", "Own endpoint"]);
  fireEvent.click(within(modal).getByRole("radio", { name: "API key" }));
  assert.deepEqual(
    {
      line: within(modal).queryByText(/Anthropic account\.$/)?.textContent,
      link: within(modal)
        .getByRole("link", { name: /Make one on Anthropic/ })
        .getAttribute("href"),
    },
    {
      line: "Paste an API key of your Anthropic account.",
      link: "https://console.anthropic.com/settings/keys",
    },
  );
});

test("Connect Codex sends the pasted key to the Codex login route of its pane", async (t) => {
  const connected: AgentLogin = {
    agent: "codex",
    kind: "api-key",
    state: "ready",
  };
  // Each pane reads its logins, connects, and reads them again.
  answerConfiguration(t, configuration({ branchSandboxes: false }));
  const requests = agentRequests(
    t,
    ...[0, 1].flatMap(() => [
      page(),
      Response.json(connected),
      page(connected),
    ]),
  );
  const panes = [
    [personal, "/v1/account/agent-logins/codex"],
    [shared, "/v1/workspaces/" + workspace.id + "/agent-logins/codex"],
  ] as const;
  for (const [index, [pane, route]] of panes.entries()) {
    await drawn(pane);
    const { modal } = openConnect("Codex");
    fireEvent.change(within(modal).getByLabelText("OpenAI API key"), {
      target: { value: "sk-pasted-key" },
    });
    await settle(() =>
      fireEvent.click(within(modal).getByTestId("connect-agent-login")),
    );
    const write = requests[index * 3 + 1];
    assert.deepEqual(
      {
        method: write?.method,
        path: write && new URL(write.url).pathname,
        body: await write?.clone().json(),
      },
      {
        method: "PUT",
        path: route,
        body: { kind: "api-key", apiKey: "sk-pasted-key" },
      },
    );
    cleanup();
  }
});

test("Remove on Codex's row asks about the Codex login, in the pane's own words, and removes it at the Codex login route", async (t) => {
  const connected: AgentLogin = {
    agent: "codex",
    kind: "api-key",
    state: "ready",
  };
  answerConfiguration(t, configuration({ branchSandboxes: false }));
  const requests = agentRequests(
    t,
    ...[0, 1].flatMap(() => [
      page(connected),
      new Response(null, { status: 204 }),
      page(),
    ]),
  );
  const panes = [
    [personal, "Remove your Codex login?", "/v1/account/agent-logins/codex"],
    [
      shared,
      "Remove Acme’s Codex login?",
      "/v1/workspaces/" + workspace.id + "/agent-logins/codex",
    ],
  ] as const;
  for (const [index, [pane, title, route]] of panes.entries()) {
    await drawn(pane);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Codex" }));
    // The menu draws its rows once the package has measured the trigger, in
    // a timer of its own, so the lookup waits for the row itself.
    fireEvent.click(
      await screen.findByRole(
        "menuitem",
        { name: "Remove" },
        { timeout: 10_000 },
      ),
    );
    const modal = screen.getByTestId("remove-agent-login-modal");
    assert.ok(within(modal).queryAllByText(title).length > 0, title);
    await settle(() =>
      fireEvent.click(within(modal).getByTestId("confirm-remove-agent-login")),
    );
    const write = requests[index * 3 + 1];
    assert.deepEqual(
      { method: write?.method, path: write && new URL(write.url).pathname },
      { method: "DELETE", path: route },
    );
    cleanup();
  }
});
