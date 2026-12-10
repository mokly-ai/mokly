import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { fakeFrame, frameView } from "../../../tests/helpers/fake_frame.js";
import { FrameError } from "../dist/adapters/frame_error.js";
import { postMessageAdapter } from "../dist/adapters/post_message_adapter.js";
import type { FrameMount } from "../dist/frame_adapter.js";
import {
  validHostMessage,
  type HostMessage,
  type MessageBody,
} from "../dist/probe/schema.js";

type RequestMessage = HostMessage & { requestId: number };

export function watch<T>(promise: Promise<T>) {
  let status: "pending" | "fulfilled" | "rejected" = "pending";
  const result = promise.then(
    (value) => {
      status = "fulfilled";
      return { status: "fulfilled", value } as const;
    },
    (error: unknown) => {
      status = "rejected";
      return {
        status: "rejected",
        code: error instanceof FrameError ? error.code : error,
      } as const;
    },
  );
  return { result, status: () => status };
}

export async function stateFixture(
  t: TestContext,
  options: Partial<FrameMount> = {},
) {
  const fake = fakeFrame();
  const mounting = postMessageAdapter({
    frameOrigin: "https://frames.test",
  }).mount(fake.frame, { ...frameView, ...options });
  fake.load();
  const nonce = fake.nonce();
  const handshakeCount = fake.posts.length;
  const send = (body: MessageBody) => fake.send(body, nonce);
  send({ type: "ready" });
  const mounted = await mounting;
  t.after(mounted.dispose);
  const requests = () =>
    fake.posts
      .slice(handshakeCount)
      .map(({ data }) => {
        const message: unknown = JSON.parse(data);
        assert.ok(validHostMessage(message, nonce));
        return message;
      })
      .filter(
        (message): message is RequestMessage =>
          "requestId" in message && typeof message.requestId === "number",
      );
  return {
    ...fake,
    mounted,
    send,
    requests,
    bodies: () =>
      requests().map((message) =>
        Object.fromEntries(
          Object.entries(message).filter(
            ([field]) => !["channel", "version", "nonce"].includes(field),
          ),
        ),
      ),
    ack: (requestId: number) => send({ type: "ack", requestId }),
    read: (requestId: number) =>
      send({ type: "content-box", requestId, contentBox: null }),
    fill: (count: number) =>
      Array.from({ length: count }, () => watch(mounted.contentBox!())),
    async barrier() {
      const result = mounted.contentBox!();
      const message = requests().at(-1)!;
      assert.equal(message.type, "measure-content");
      send({
        type: "content-box",
        requestId: message.requestId,
        contentBox: null,
      });
      await result;
    },
  };
}
