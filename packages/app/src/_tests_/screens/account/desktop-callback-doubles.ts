import type { Session } from "../../../api/types";
import type { SessionState } from "../../../session/context";

export const signedIn: Session = {
  user: {
    id: "01994f10-0000-7000-8000-000000000011",
    name: "Person",
    email: "person@example.com",
    githubConnected: false,
    githubTokenUsable: false,
  },
  workspaceIds: [],
};

export const observed = {
  reads: 0,
  adopted: [] as Session[],
  replaced: [] as string[],
  pushed: [] as string[],
};

export function readSession(): Promise<Session> {
  observed.reads += 1;
  return Promise.resolve(signedIn);
}

export function useSession() {
  const state: SessionState = { status: "signed-out" };
  return {
    state,
    adopt(session: Session) {
      observed.adopted.push(session);
    },
    reload: async () => undefined,
  };
}

export function useRouter() {
  return {
    push(href: string) {
      observed.pushed.push(href);
    },
    replace(href: string) {
      observed.replaced.push(href);
      window.history.replaceState(window.history.state, "", href);
    },
  };
}
