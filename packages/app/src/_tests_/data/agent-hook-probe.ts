import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { tabAt, withWindowAsync } from "../page-window";

/** Render a hook in a Node document fragment with no painted elements. */
export async function probeAgentHook<Input, Output>(
  useProbe: (input: Input) => Output,
  run: (
    show: (input: Input) => Promise<void>,
    snapshots: Output[],
  ) => Promise<void>,
): Promise<void> {
  const page = Object.assign(new EventTarget(), {
    location: tabAt(),
    event: undefined,
    HTMLIFrameElement: class {},
  });
  const fragment = Object.assign(new EventTarget(), {
    nodeType: 11,
    nodeName: "#document-fragment",
    ownerDocument: new EventTarget(),
    textContent: "",
    firstChild: null,
  });
  const snapshots: Output[] = [];
  function Probe({ input }: { input: Input }) {
    snapshots.push(useProbe(input));
    return null;
  }

  await withWindowAsync(page, async () => {
    const root = createRoot(fragment as unknown as DocumentFragment);
    const show = async (input: Input) => {
      await act(async () => {
        root.render(createElement(Probe, { input }));
      });
    };
    try {
      await run(show, snapshots);
    } finally {
      act(() => root.unmount());
    }
  });
}
