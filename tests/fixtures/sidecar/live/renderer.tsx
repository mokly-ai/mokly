import type { Renderer } from "@mokly/mokly";

const renderer: Renderer = ({ node, entry }) => ({
  node: (
    <main>
      <section aria-label={entry.title}>{node}</section>
    </main>
  ),
});

export default renderer;
