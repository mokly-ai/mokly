import { domNode } from "../dom_methods.js";
import type { PageDocument, PageMutation, PageNode } from "../page_types.js";

import type { ProbeEnvironment } from "./runtime_types.js";

export function observeDocument(
  doc: PageDocument,
  node: PageNode<Document>,
  environment: ProbeEnvironment,
  changed: () => void,
  mutated: (records: readonly PageMutation[]) => void,
) {
  const resize = new environment.ResizeObserver(changed);
  const mutations = new environment.MutationObserver(mutated);
  if (doc.body) resize.observe(domNode(doc.body));
  mutations.observe(domNode(node), {
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true,
  });
  return {
    __flush() {
      const records = mutations.takeRecords();
      if (records.length) mutated(records);
    },
    __disconnect() {
      resize.disconnect();
      mutations.disconnect();
    },
  };
}
