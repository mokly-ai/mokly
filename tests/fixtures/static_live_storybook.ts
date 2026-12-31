export const liveStorybookFiles = {
  "package.json": '{"type":"module"}',
  "mokly.config.json": JSON.stringify({
    compiler: "vite",
    repoRoot: ".",
    storybook: ".storybook",
    roots: [{ dir: "specs" }],
    colorSchemes: ["light", "dark"],
  }),
  ".storybook/main.ts": `export default {
    framework: "@storybook/nextjs-vite",
    stories: ["../specs/*.stories.tsx"],
  };`,
  ".storybook/preview.tsx": `import React from "react";
  export default {
    decorators: [(Story) => <section aria-label="Story preview"><Story /></section>],
  };`,
  "specs/card.stories.tsx": `import React, { useState } from "react";
  function Card({ label }) {
    const [count, setCount] = useState(0);
    return <button onClick={() => setCount(count + 1)}>{label}: {count}</button>;
  }
  export default {
    title: "Story card",
    render: (args, { loaded, globals }) =>
      <Card label={[args.label, loaded.label, globals.moklyColorScheme].join(" ")} />,
  };
  export const Hidden = { tags: ["!mokly"], args: { label: "Hidden" } };
  export const Primary = {
    args: { label: "First" },
    loaders: [() => ({ label: "primary" })],
  };
  export const WithSavedLabel = {
    args: { label: "Saved" },
    loaders: [() => ({ label: "variant" })],
  };`,
};
