import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";
import { bundleParams } from "../helpers/sidecar.js";

export const storyFile = "card.stories.tsx";
export const targetFile = "target.mockup.tsx";
export const styleFile = "card.module.css";
export const previewStyleFile = "preview.css";
export const previewCss =
  'section[aria-label="dark language"] { background-color: rgb(19, 39, 59); }';
export const logoFile = "card.svg";
export const logo =
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>';
export const storyProps = { label: "saved", tone: "green" };
export type LiveStorySetup = "esbuild" | "react-vite" | "nextjs-vite";

export async function liveStoryProject(
  context: { after(cleanup: () => void | Promise<void>): void },
  setup: LiveStorySetup,
): Promise<{ root: string; params: BundleParams }> {
  const vite = setup !== "esbuild";
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-live-story-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, ".storybook"));
  await fs.mkdir(path.join(root, "__mocks__"));
  await fs.symlink(
    path.resolve("node_modules"),
    path.join(root, "node_modules"),
    "junction",
  );
  const files = {
    "package.json": '{"type":"module"}',
    ".storybook/main.ts": `export default { framework: "@storybook/${vite ? setup : "nextjs-vite"}", stories: ["../*.stories.tsx"] };`,
    ".storybook/preview.tsx": preview(vite),
    ".env.development":
      "STORYBOOK_LIVE_LABEL=storyenv\nVITE_LIVE_LABEL=viteenv\n",
    "vite.config.ts": `export default {
      plugins: [{
        name: 'live-test',
        transform(code, id) {
          if (id.endsWith('.stories.tsx'))
            return code.replace('__LIVE_PLUGIN__', 'consumer Vite plugin');
        },
      }],
      css: { modules: { generateScopedName: 'fixture_[local]', localsConvention: 'camelCaseOnly' } },
    };`,
    "renderer.tsx": `import React from "react";
      export default ({ node }) => <main aria-label="Team renderer">{node}</main>;`,
    "session.ts": `export const session = () => 'real session';`,
    "__mocks__/session.ts": `export const session = () => 'mocked session';`,
    "automatic.ts": `export const automatic = () => 'original';`,
    "story-context.ts": `import { createContext } from "react";
      export const Language = createContext("missing provider");`,
    [targetFile]: `import React from "react";
      import { defineComponent } from "@mokly/mokly";
      export const Target = defineComponent({ title: "Target", description: "", render: () => <p>Target</p> });`,
    [storyFile]: stories(setup),
    [styleFile]: ".card-panel { color: rgb(23, 45, 67) }",
    [previewStyleFile]: previewCss,
    [logoFile]: logo,
  };
  await Promise.all(
    Object.entries(files).map(([name, text]) =>
      fs.writeFile(path.join(root, name), text),
    ),
  );
  return {
    root,
    params: bundleParams({
      sourceRoot: root,
      vite,
      entryFiles: [targetFile],
      storiesFiles: [storyFile],
      parts: [{ storybook: ".storybook", renderer: "renderer.tsx" }],
    }),
  };
}

function preview(vite: boolean): string {
  return `
    import React from "react";
    import { Language } from "../story-context.ts";
    import "../${previewStyleFile}";
    ${
      vite
        ? `import { sb } from "storybook/test";
      sb.mock(import("../session.ts"));
      sb.mock(import("../automatic.ts"));`
        : ""
    }
    let ready = false;
    const cleanup = (name) => {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("cleanup", (localStorage.getItem("cleanup") ?? "") + name);
      }
    };
    export default {
      initialGlobals: { language: "preview language" },
      decorators: [(Story, context) => <Language.Provider value={context.globals.language}>
        <section aria-label={context.globals.language}><Story /></section>
      </Language.Provider>],
      beforeAll() {
        ready = true;
        return () => { ready = false; cleanup("all"); };
      },
      beforeEach(context) {
        if (!ready) throw new Error("beforeAll did not run");
        context.args.label += " hooked";
        return () => cleanup("preview/");
      },
      afterEach() { throw new Error("afterEach ran"); },
    };
  `;
}

function stories(setup: LiveStorySetup): string {
  const vite = setup !== "esbuild";
  const next = setup === "nextjs-vite";
  return `
    import React, { useContext, useState } from "react";
    import { MockLink } from "@mokly/mokly";
    import styled from "styled-components";
    import { Language } from "./story-context.ts";
    import { session } from "./session.ts";
    import { automatic } from "./automatic.ts";
    import { Target } from "./target.mockup.tsx";
    import icon from "./card.svg";
    ${next ? 'import { usePathname } from "next/navigation";' : ""}
    ${
      vite
        ? `
      import { cardPanel } from "./card.module.css";
      const plugin = "__LIVE_PLUGIN__";
      const env = [import.meta.env.STORYBOOK_LIVE_LABEL, import.meta.env.VITE_LIVE_LABEL].join("/");
    `
        : `
      import styles from "./card.module.css";
      const cardPanel = styles["card-panel"];
      const plugin = "esbuild";
      const env = "plain";
    `
    }
    const Counter = styled.button(({ $active }) => ({
      borderColor: $active ? "rgb(41, 61, 81)" : "rgb(91, 111, 131)",
    }));
    function Card({ args, globals, loaded }) {
      const [count, set] = useState(0);
      const language = useContext(Language);
      const address = ${next ? "usePathname()" : '"no router"'};
      return <article className={cardPanel}>
        <p>{[args.label, loaded.message, globals.moklyViewport, globals.moklyColorScheme,
          language, session(), String(automatic()), address, plugin, env].join("|")}</p>
        <Counter $active={count > 0} onClick={() => set(count + 1)}>Count {count}</Counter>
        {count > 0 && <MockLink to={Target} fragment="Example">Visit target</MockLink>}
        <img src={${next ? "icon.src" : "icon"}} alt="Card icon" />
      </article>;
    }
    export default {
      title: "Live Card",
      render: (args, { globals, loaded }) => <Card {...{ args, globals, loaded }} />,
      args: { label: "authored", tone: "green", unset: "authored fallback", hidden: "conditional" },
      argTypes: { tone: { mapping: { green: "mapped tone" } }, hidden: { if: { arg: "shown", truthy: true } } },
      parameters: { mokly: { viewports: { mobile: { language: "mobile language" } }, colorSchemes: { dark: { language: "dark language" } } } },
    };
    export const Primary = {
      globals: { language: "story language" },
      loaders: [(context) => {
        ${next ? `usePathname.mockReturnValue("/fixture");` : ""}
        const args = context.args;
        return { message: [args.tone, "unset" in args, "hidden" in args].join("/") };
      }],
      beforeEach: () => () => {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("cleanup", "story/");
          return new Promise(() => {});
        }
      },
      play() { throw new Error("play ran"); },
    };
    export const Broken = {
      render: () => {
        if ("document" in globalThis) throw new Error("The story failed");
        return <p id="static-story">Static story fallback</p>;
      },
    };
    export const Excluded = {
      tags: ["!mokly"],
      render: () => <p>excluded-story-sentinel</p>,
    };
  `;
}
