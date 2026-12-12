import type { TestContext } from "node:test";

import {
  fakeFrame,
  frameView,
  instanceKey,
} from "../../../tests/helpers/fake_frame.js";
import { FrameError } from "../dist/adapters/frame_error.js";
import { postMessageAdapter } from "../dist/adapters/post_message_adapter.js";
import { WIRE_VERSION, type WireVersion } from "../dist/probe/schema.js";

export const otherKey = "b".repeat(64);
export const box = { x: 0, y: 0, width: 0, height: 0 };
export const element = (number: number, count = 0) => ({
  element: number,
  boxes: Array.from({ length: count }, () => box),
});
export const range = (number: number, count = 0) => ({
  id: `r-${number}`,
  boxes: Array.from({ length: count }, () => box),
});
export const boundary = (key = instanceKey, ids = [0]) => ({
  key,
  ranges: ids.map((number) => range(number)),
});

export function rangeUsage(owners: readonly string[]) {
  const original = frameView.usage;
  if (original.status !== "ready") throw new Error("Expected ready usage");
  return {
    ...original,
    instances: [...new Set(owners)].map((key, order) => ({
      ...original.instances[0]!,
      key,
      id: `instance-${order}`,
      order,
    })),
    ranges: owners.map((instanceKey, number) => ({
      id: `r-${number}`,
      target: { kind: "instance" as const, instanceKey },
    })),
  };
}

export async function listFixture(
  t: TestContext,
  usage = frameView.usage,
  version: WireVersion = WIRE_VERSION,
) {
  const fake = fakeFrame();
  const mounting = postMessageAdapter({
    frameOrigin: "https://frames.test",
  }).mount(fake.frame, { ...frameView, usage });
  fake.load();
  const nonce = fake.nonce();
  const send = (body: object) =>
    fake.raw(
      JSON.stringify({
        channel: "mokly-frame-probe",
        version,
        nonce,
        ...body,
      }),
    );
  send({ type: "ready" });
  const mounted = await mounting;
  t.after(mounted.dispose);
  return { ...fake, mounted, send };
}

export const outcome = <T>(promise: Promise<T>) =>
  promise.then(
    (value) => ({ status: "fulfilled", value }) as const,
    (error: unknown) =>
      ({
        status: "rejected",
        code: error instanceof FrameError ? error.code : "unknown",
      }) as const,
  );
