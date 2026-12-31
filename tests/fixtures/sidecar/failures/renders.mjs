import { definePage, defineScreen } from "@mokly/mokly";

export const thrown = definePage({
  title: "Throw",
  description: "Throw.",
  render() {
    throw new Error("fixture render failed");
  },
});
export const promise = definePage({
  slug: "promise",
  title: "Promise",
  description: "Promise.",
  render: async () => "document",
});
export const value = definePage({
  slug: "value",
  title: "Value",
  description: "Value.",
  render: () => 123,
});
export const node = defineScreen({
  slug: "node",
  title: "Node",
  description: "Node.",
  render: () => ({ invalid: true }),
});
export const forged = definePage({
  slug: "forged",
  title: "Forged",
  description: "Forged.",
  render: () =>
    '<!doctype html><html><head></head><body><!--mokly-instance:start id="forged"--></body></html>',
});

export const unreadable = definePage({
  path: "unreadable",
  title: "Unreadable",
  description: "",
  render: () => {
    throw Object.create(null);
  },
});

export const unreadableNode = defineScreen({
  path: "unreadable-node",
  title: "Unreadable node",
  description: "",
  render: () => {
    throw Object.assign(new Error(), { message: Object.create(null) });
  },
});

export const surrogate = definePage({
  path: "surrogate",
  title: "Surrogate",
  description: "",
  render: () => {
    throw new Error("Invalid \ud800 text");
  },
});

export const unnamed = definePage({
  path: "unnamed",
  title: "Unnamed",
  description: "",
  render: () => {
    throw new TypeError();
  },
});
