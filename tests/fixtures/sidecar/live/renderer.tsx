import type { Renderer } from "@mokly/mokly";

const renderer: Renderer = ({ node, entry }) => ({
  node: <section aria-label={entry.title}>{node}</section>,
});

export default renderer;
