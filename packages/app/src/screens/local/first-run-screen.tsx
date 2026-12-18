import type { ReactNode } from "react";

import { Action } from "../../components/action";
import type { AddStep } from "../../local/add-flow";
import type { ShownAddStep } from "../../local/add-history";
import { homeRelative } from "../../local/host-view";
import { useDesktopSignIn } from "../../navigation/use-desktop-sign-in";
import { useSession } from "../../session/context";
import type { AddFlow } from "../../viewer/local/repositories-panel";
import { AccountShell } from "../account/account-shell";
import type { AccountIdentityKind } from "../account/account-shell";

import {
  AnotherFolder,
  ConfigurationChoice,
  ReadingConfiguration,
} from "./configuration-step";

/**
 * Who the panel's header names during an add: the reader while signed in,
 * the identity's waiting form while the session read runs, and nobody while
 * signed out or after the read failed.
 */
function useStepIdentity(): AccountIdentityKind {
  const { state } = useSession();
  switch (state.status) {
    case "signed-in":
      return { kind: "signed-in", user: state.session.user };
    case "loading":
      return { kind: "waiting" };
    case "signed-out":
    case "error":
      return { kind: "none" };
  }
}

/** What one screen of the first run draws in the account panel. */
interface StepPanel {
  title: string;
  detail?: string;
  body: ReactNode;
}

/** The actions of a step, stacked as the account panel stacks them. */
function Actions({ children }: { children: ReactNode }) {
  return <div className="fo-account-actions">{children}</div>;
}

/** Try again, which reads the step's folder again, or opens the dialog. */
function ReadAgain({ flow, folder }: { flow: AddFlow; folder: string | null }) {
  return (
    <Action
      label="Try again"
      tone="primary"
      icon="retry"
      block
      onPress={() => flow.readAgain(folder)}
      write={{ working: flow.working.read, sendable: true }}
      operation="Reading the folder"
      testID="local-folder-retry"
    />
  );
}

/**
 * What each step of an add draws. A folder is written from `~`: the reading
 * step names the folder that it reads, the configuration step its
 * repository's folder, the step of no configuration the picked folder in its
 * sentence, and the step of a folder in no Git repository the picked folder.
 * The step of a folder that the app could not read names none. `edit`
 * changes the step in its own entry, as the Config path field does.
 */
function stepPanel(
  { key, step }: ShownAddStep,
  edit: (step: AddStep) => void,
  flow: AddFlow,
  home: string,
): StepPanel {
  const folder = (path: string) => homeRelative(path, home);
  switch (step.kind) {
    case "reading":
      return {
        title: "Choose a configuration",
        detail: folder(step.folder),
        body: <ReadingConfiguration flow={flow} />,
      };
    case "configurations":
      return {
        title: "Choose a configuration",
        detail: folder(step.repositoryFolder),
        body: (
          <ConfigurationChoice
            key={key}
            step={step}
            onChoose={(chosen) => edit({ ...step, chosen })}
            flow={flow}
          />
        ),
      };
    case "no-configuration":
      return {
        title: "Add a Mokly configuration",
        detail: `Add mokly.config.json to Git in ${folder(step.folder)}, then try again.`,
        body: (
          <Actions>
            <ReadAgain flow={flow} folder={step.folder} />
            <AnotherFolder flow={flow} />
          </Actions>
        ),
      };
    case "not-repository":
      return {
        title: "Choose a folder in a Git repository",
        detail: folder(step.folder),
        body: (
          <Actions>
            <AnotherFolder flow={flow} tone="primary" />
          </Actions>
        ),
      };
    case "unreadable":
      return {
        title: "Mokly couldn’t read this folder",
        body: (
          <Actions>
            <ReadAgain flow={flow} folder={step.folder} />
            <AnotherFolder flow={flow} />
          </Actions>
        ),
      };
  }
}

/**
 * The desktop app's first run with nothing to open: Choose folder adds a
 * repository, and Sign in opens the approval page in the browser. The window
 * is signed out, so the header names nobody.
 */
function firstRunPanel(flow: AddFlow, onSignIn: () => void): StepPanel {
  return {
    title: "Add a repository",
    body: (
      <Actions>
        <Action
          label="Choose folder"
          tone="primary"
          block
          onPress={flow.chooseFolder}
          write={{ working: flow.working.choose, sendable: true }}
          operation="Choosing a folder"
          testID="local-choose-folder"
        />
        <Action
          label="Sign in"
          tone="secondary"
          icon="external"
          block
          onPress={onSignIn}
          testID="local-first-run-sign-in"
        />
      </Actions>
    ),
  };
}

/**
 * `/local` in the desktop app's window: the first run, or the step of an add
 * that the address names, in the account panel on the dotted canvas. Every
 * step but the one of a folder that the app could not read names a folder,
 * written from `~`. `onChange` changes the step that the entry with `key`
 * shows.
 */
export function FirstRunScreen({
  shown,
  onChange,
  flow,
  homeFolder,
}: {
  shown: ShownAddStep | undefined;
  onChange: (key: string, step: AddStep) => void;
  flow: AddFlow;
  homeFolder: string;
}) {
  const identity = useStepIdentity();
  const signIn = useDesktopSignIn(window.location.pathname);
  const panel =
    shown === undefined
      ? firstRunPanel(flow, signIn.press)
      : stepPanel(shown, (step) => onChange(shown.key, step), flow, homeFolder);
  return (
    <AccountShell
      screen="local-first-run"
      title={panel.title}
      identity={shown === undefined ? { kind: "none" } : identity}
      {...(panel.detail === undefined ? {} : { detail: panel.detail })}
    >
      {panel.body}
    </AccountShell>
  );
}
