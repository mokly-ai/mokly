import assert from "node:assert/strict";
import test from "node:test";

import { Window as BrowserWindow } from "happy-dom";

import { withMembers } from "../../../tests/helpers/document_members.js";
import { frameView, instanceKey } from "../../../tests/helpers/fake_frame.js";
import { sameOriginAdapter } from "../dist/adapters/same_origin_adapter.js";

test("a same-origin mount lists layer objects whose ids outlive a usage update", async (t) => {
  const host = new BrowserWindow({ url: "https://app.test" });
  const url = new URL(
    "/static/mokly-generated/home/index.mobile.html",
    host.location.href,
  );
  const page = new BrowserWindow({ url: url.href });
  t.after(async () => {
    await page.happyDOM.close();
    await host.happyDOM.close();
  });
  const frame = host.document.createElement("iframe");
  frame.setAttribute("src", url.href);
  const doc = page.document;
  doc.body.innerHTML = `<!--mokly-instance:start id="r-0" instance="${instanceKey}"--><button id="go">a</button><!--mokly-instance:end id="r-0"-->`;
  Object.defineProperty(page, "frameElement", { value: frame });
  withMembers(doc, { fonts: new page.EventTarget(), readyState: "complete" });
  Object.defineProperty(frame, "contentDocument", { value: doc });
  frame.dispatchEvent(new host.Event("load"));
  const mounted = await sameOriginAdapter().mount(
    frame as unknown as HTMLIFrameElement,
    { url, usage: frameView.usage },
  );
  t.after(mounted.dispose);

  const first = await mounted.listElements!();
  // An element that the frame first reports later gets a later id, so a
  // reset of the ids would give the two elements other ids in tree order.
  doc.body.prepend(doc.createElement("p"));
  const before = await mounted.listElements!();
  await mounted.updateUsage!(frameView.usage);
  const after = await mounted.listElements!();
  const [button] = first.layers;
  assert.deepEqual(
    { first, after },
    {
      first: {
        layers: [
          {
            element: button!.element,
            tag: "button",
            namespace: "html",
            parent: null,
            region: "r-0",
            id: "go",
            className: null,
            text: 3826002220,
          },
        ],
        places: [],
      },
      after: before,
    },
  );
});
