/**
 * The Install guide, word for word from the workspace package's
 * `docs/guides/start/install.md`: its six sections, with each shell
 * command in a code panel under its fence language and a `$` prompt. The
 * version follows the workspace `@mokly/mokly` package, as the guide's
 * release markers keep it.
 */

import { CodePanel, type CodeLine } from "./code_panel.js";
import type { DocsPage } from "./docs-pages.js";
import { PACKAGE_VERSION } from "./version.js";

/** One shell command, as the guide's `shell` fence renders it. */
function Shell({ line }: { line: CodeLine }) {
  return <CodePanel language="shell" lines={[line]} prompt />;
}

const RUN_INIT: CodeLine = [
  ["fn", "npx"],
  " ",
  ["string", "@mokly/mokly"],
  " ",
  ["keyword", "init"],
];

const INSTALL_DEPENDENCIES: CodeLine = [
  ["fn", "npm"],
  " ",
  ["keyword", "install"],
];

const INSTALL_MOKLY: CodeLine = [
  ["fn", "npm"],
  " ",
  ["keyword", "install"],
  " ",
  ["attr", "--save-dev"],
  " ",
  ["string", "@mokly/mokly"],
];

const INSTALL_REACT: CodeLine = [
  ["fn", "npm"],
  " ",
  ["keyword", "install"],
  " ",
  ["attr", "--save-dev"],
  " ",
  ["string", "react"],
  " ",
  ["string", "react-dom"],
];

const RUN_LOCAL: CodeLine = [
  ["fn", "npx"],
  " ",
  ["attr", "--no-install"],
  " ",
  ["type", "mokly"],
  " ",
  ["attr", "--version"],
];

const RUN_RELEASE: CodeLine = [
  ["fn", "npx"],
  " ",
  ["attr", "--package"],
  " ",
  ["string", "@mokly/mokly"],
  " ",
  ["type", "mokly"],
  " ",
  ["attr", "--help"],
];

const PIN_VERSION: CodeLine = [
  ["fn", "npm"],
  " ",
  ["keyword", "install"],
  " ",
  ["attr", "--save-dev"],
  " ",
  ["string", "@mokly/mokly"],
  ["number", `@${PACKAGE_VERSION}`],
];

/** The Install page, the second guide of Getting started. */
export const INSTALL_PAGE: DocsPage = {
  description:
    "Add Mokly to the repository that holds the components your screens are made of.",
  file: "start/install.md",
  next: {
    description: "Tell Mokly which authored files belong to the catalogue.",
    section: "Getting started",
    title: "Configure",
  },
  previous: {
    description:
      "Give a coding agent one prompt that sets Mokly up and writes the first mockups.",
    section: "Getting started",
    title: "Set up with an agent",
  },
  section: "Getting started",
  sections: [
    {
      body: (
        <>
          <p>
            Run <code>init</code> in the directory that holds your{" "}
            <code>package.json</code>:
          </p>
          <Shell line={RUN_INIT} />
          <p>
            <code>init</code> adds <code>@mokly/mokly</code> to your development
            dependencies and adds the scripts <code>mokly</code> and{" "}
            <code>mokly:check</code>. It writes <code>mokly.config.json</code>,
            a first screen and the agent skill. It does not install packages.
            Install them with the command that it prints, such as:
          </p>
          <Shell line={INSTALL_DEPENDENCIES} />
          <p>
            The first screen is a React screen when your package uses React 19,
            otherwise an HTML screen. init lists every file that it writes. To
            let a coding agent run these steps and write your first mockups, use
            the prompt of Set up with an agent.
          </p>
        </>
      ),
      id: "set-up-with-one-command",
      title: "Set up with one command",
    },
    {
      body: (
        <>
          <p>
            Mokly runs from your own repository as a development dependency.
          </p>
          <Shell line={INSTALL_MOKLY} />
          <p>
            An HTML-only catalogue needs neither React nor React DOM. Screens
            and components written in React need React and React DOM 19 or newer
            in your repository. Install them when your repository does not have
            them yet:
          </p>
          <Shell line={INSTALL_REACT} />
          <p>
            The package is <code>@mokly/mokly</code> and its executable is{" "}
            <code>mokly</code>. This documentation describes version{" "}
            {PACKAGE_VERSION}.
          </p>
        </>
      ),
      id: "install-the-package-by-hand",
      title: "Install the package by hand",
    },
    {
      body: (
        <>
          <p>
            Run the local executable with <code>npx</code>. In a repository that
            has Mokly as a development dependency, <code>--no-install</code>{" "}
            keeps npm from reaching the registry.
          </p>
          <Shell line={RUN_LOCAL} />
          <p>
            On a machine without the dependency you can run one published
            release directly:
          </p>
          <Shell line={RUN_RELEASE} />
        </>
      ),
      id: "run-the-command",
      title: "Run the command",
    },
    {
      body: (
        <>
          <p>
            To reproduce one exact release, on another machine or in a job,
            install the version rather than the range:
          </p>
          <Shell line={PIN_VERSION} />
        </>
      ),
      id: "pin-a-version",
      title: "Pin a version",
    },
    {
      body: (
        <ul>
          <li>
            Node.js 22.15 or newer, excluding Node 23 and Node 24.14 through
            24.18. If you use Node 24, select 24.19 or later to avoid the
            affected runtime releases. On an excluded version, the install
            succeeds and <code>mokly</code> stops at its first command with a
            message that names the Node version to install.
          </li>
          <li>
            A repository that holds your screens and components, or somewhere to
            write new ones.
          </li>
          <li>Git, once you want to compare a branch with its base.</li>
        </ul>
      ),
      id: "what-you-need",
      title: "What you need",
    },
    {
      body: (
        <p>
          Configure where Mokly finds your screens. After <code>init</code>, the
          configuration already uses the <code>specs</code> folder.
        </p>
      ),
      id: "next",
      title: "Next",
    },
  ],
  size: { desktop: "856 × 3455", mobile: "370 × 4097" },
  title: "Install",
};
