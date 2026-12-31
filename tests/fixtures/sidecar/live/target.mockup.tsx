import { defineScreen } from "@mokly/mokly";

export const Target = defineScreen({
  path: "group/target",
  title: "Target",
  description: "A link target in a different part.",
  render: () => (
    <main>
      <p id="Anchor">Target</p>
      <p id="é">Portable target</p>
    </main>
  ),
});
