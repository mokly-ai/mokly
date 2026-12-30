/**
 * State the list role of each bullet list of a Markdown document. The
 * document's stylesheet draws a small box in place of each marker, and
 * Safari exposes a list without markers as a group, so a reader loses the
 * list and its item count. A numbered list keeps its markers and its role.
 */

import type { HastPluginDefinition } from "satteri";

export const listRole: HastPluginDefinition = {
  name: "mokly-list-role",
  element: {
    filter: ["ul"],
    visit(node, tree) {
      tree.setProperty(node, "role", "list");
    },
  },
};
