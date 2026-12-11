import { act } from "react";
import { createRoot } from "react-dom/client";

import { session } from "./fixture";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const pending = new Map<number, (answer: Response) => void>();
const headers = new Map<number, Headers>();
let reads = 0;

window.moklyDesktopAuth = {
  deviceLabel: async () => "Test computer",
  accessToken: async () => ({ ok: true, value: "mka_" + "a".repeat(64) }),
  exchangeCode: async () => ({ ok: true, value: undefined }),
  signOut: async () => ({ ok: true, value: undefined }),
};

function report(id: string, value: string): void {
  document.getElementById(id)?.replaceChildren(value);
}

globalThis.fetch = (input) =>
  new Promise<Response>((resolve) => {
    pending.set(++reads, resolve);
    if (input instanceof Request) headers.set(reads, input.headers);
    report("reads", String(reads));
    report("pending", [...pending.keys()].join(","));
  });

async function answer(read: number, connected: boolean): Promise<void> {
  await act(async () => {
    const resolve = pending.get(read);
    if (!resolve) throw new Error(`Session read ${read} is not pending`);
    pending.delete(read);
    report("pending", [...pending.keys()].join(","));
    const issued = session(connected);
    resolve(
      new Response(
        JSON.stringify({
          user: issued.user,
          workspaceIds: issued.workspaceIds,
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      ),
    );
  });
  report("completed", String(read));
  report(
    "auth",
    headers.get(read)?.get("Authorization")?.startsWith("Bearer ")
      ? "bearer"
      : "missing",
  );
}

async function mount(): Promise<void> {
  // The API client takes this probe's held fetch when its module first loads.
  const { mutationHeaders } = await import("../../api/client");
  const { SessionProvider, useSession } = await import("../../session/context");

  function Probe() {
    const { state } = useSession();
    return (
      <>
        <output aria-label="Session status">{state.status}</output>
        <output aria-label="GitHub connection">
          {state.status === "signed-in"
            ? state.session.user.githubConnected
              ? "connected"
              : "not connected"
            : ""}
        </output>
        <output aria-label="CSRF token">
          {mutationHeaders()["X-CSRF-Token"] || "none"}
        </output>
        <output id="reads" aria-label="Session reads" />
        <output id="pending" aria-label="Unanswered reads" />
        <output id="completed" aria-label="Completed read" />
        <output id="auth" aria-label="Authentication" />
        <button onClick={() => window.dispatchEvent(new Event("focus"))}>
          Focus window
        </button>
        <button onClick={() => void answer(1, false)}>Answer startup</button>
        <button onClick={() => void answer(3, true)}>Answer newer focus</button>
        <button onClick={() => void answer(2, false)}>
          Answer older focus
        </button>
      </>
    );
  }

  const container = document.getElementById("session-probe");
  if (!container) throw new Error("The session test container is missing");
  await act(async () => {
    createRoot(container).render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
  });
}

void mount();
