import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render, within } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";

import { MoklyViewer } from "../src/index.js";

import {
  rawDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { stubFrameAdapter } from "./embedded_serve_view.js";
import { HOME, ORIGIN } from "./refresh_publication_fixtures.js";
import { registerShellDocument } from "./refresh_shell_fixture.js";

const DETAILS = "product/browse/details";
const TOUR = "tour";

/** One detail file that a viewer reads, and that waits for the test. */
interface DetailRead {
  path: string;
  signal: AbortSignal;
  answer(description: string): void;
  fail(): void;
}

/** One `detail` function of a host, with its calls and the reads they start. */
interface HostSource {
  calls: string[];
  reads: DetailRead[];
  detail(path: string): URL;
}

/** A host whose sources name a URL, so that each read has an abort signal. */
function detailHost(t: TestContext) {
  const sources: HostSource[] = [];
  const errors: string[] = [];
  const index = rawIndexFixture();
  t.mock.method(globalThis, "fetch", (input: URL, init: RequestInit) => {
    const [, source, ...rest] = input.pathname.split("/");
    const path = rest.join("/");
    return new Promise<Response>((resolve, reject) =>
      sources[Number(source)]!.reads.push({
        path,
        signal: init.signal!,
        answer(description) {
          const file = rawDetailFixtures().current[path]!;
          file.entries[0]!.details.description = description;
          const response = Response.json(file);
          Object.defineProperty(response, "url", { value: input.href });
          resolve(response);
        },
        fail: () => reject(new TypeError("offline")),
      }),
    );
  });
  return {
    errors,
    source(): HostSource {
      const calls: string[] = [];
      const root = `${ORIGIN}/${sources.length}/`;
      const source: HostSource = {
        calls,
        reads: [],
        detail(path) {
          calls.push(path);
          return new URL(path, root);
        },
      };
      sources.push(source);
      return source;
    },
    viewer: (screenPath: string, { detail }: HostSource) => (
      <MoklyViewer
        baseUrl={ORIGIN}
        defaultSelection={{ screenPath }}
        detail={detail}
        frameAdapter={stubFrameAdapter}
        index={index}
        onError={(error) => errors.push(error.code)}
      />
    ),
  };
}

const aborted = ({ reads }: HostSource) =>
  reads.map(({ signal }) => signal.aborted);

async function mount(node: ReactNode, strict: boolean) {
  const mode = (content: ReactNode) =>
    strict ? <StrictMode>{content}</StrictMode> : content;
  const view = render(mode(node));
  await act(flush);
  return {
    container: view.container,
    unmount: () => view.unmount(),
    async change(next: ReactNode) {
      view.rerender(mode(next));
      await act(flush);
    },
  };
}

async function settle(run: () => void): Promise<void> {
  await act(async () => {
    run();
    await flush();
  });
}

for (const strict of [false, true])
  for (const { route, files } of [
    { route: HOME, files: [HOME] },
    { route: TOUR, files: [TOUR, HOME, DETAILS] },
  ])
    test(`${route} asks the detail source once for each file ${strict ? "under" : "without"} StrictMode, and shows the answers`, async (t) => {
      registerShellDocument(t, "/");
      const host = detailHost(t);
      const source = host.source();
      const view = await mount(host.viewer(route, source), strict);
      assert.deepEqual(source.calls, files);
      await settle(() => {
        for (const read of source.reads) read.answer(`About ${read.path}`);
      });
      assert.ok(within(view.container).getByText(`About ${route}`));
      assert.deepEqual(source.calls, files);
      assert.deepEqual(host.errors, []);
    });

test("a viewer that unmounts under StrictMode aborts its running detail requests", async (t) => {
  registerShellDocument(t, "/");
  const host = detailHost(t);
  const source = host.source();
  const view = await mount(host.viewer(TOUR, source), true);
  assert.deepEqual(aborted(source), [false, false, false]);
  view.unmount();
  await flush();
  assert.deepEqual(aborted(source), [true, true, true]);
  for (const read of source.reads) read.fail();
  await flush();
  assert.deepEqual(host.errors, []);
});

test("a new detail source aborts the requests of the old one, whose late answers change nothing", async (t) => {
  registerShellDocument(t, "/");
  const host = detailHost(t);
  const [old, next] = [host.source(), host.source()];
  const view = await mount(host.viewer(TOUR, old), true);
  const page = within(view.container);
  await view.change(host.viewer(TOUR, next));
  await settle(() => {
    for (const read of next.reads) read.answer(`New ${read.path}`);
  });
  assert.ok(page.getByText(`New ${TOUR}`));
  assert.deepEqual(aborted(old), [true, true, true]);
  await settle(() => {
    const [routed, ...steps] = old.reads;
    routed!.answer("Old tour");
    for (const step of steps) step.fail();
  });
  assert.ok(page.getByText(`New ${TOUR}`));
  assert.equal(page.queryByText("Old tour"), null);
  assert.deepEqual(next.calls, [TOUR, HOME, DETAILS]);
  assert.deepEqual(host.errors, []);
});

test("two viewers of one detail source on a page each keep their own requests", async (t) => {
  registerShellDocument(t, "/");
  const host = detailHost(t);
  const source = host.source();
  const page = (first: boolean) => (
    <>
      {first ? <div key="first">{host.viewer(HOME, source)}</div> : null}
      <div key="second">{host.viewer(HOME, source)}</div>
    </>
  );
  const view = await mount(page(true), true);
  assert.deepEqual(source.calls, [HOME, HOME]);
  await view.change(page(false));
  assert.deepEqual(aborted(source), [true, false]);
  await settle(() => source.reads[1]!.answer("Second viewer"));
  assert.ok(within(view.container).getByText("Second viewer"));
});
