import type { TestContext } from "node:test";

import createClient from "openapi-fetch";

import type { paths } from "../../api/generated/schema";
import { createLiveClient } from "../../data/live-client";
import { observeProjectReads } from "../../data/project-reads";

export const apiOrigin = "https://api.example";
const projectId = "project";

export function restFixture(fetch?: (request: Request) => Promise<Response>) {
  let status = 200;
  const rest = createClient<paths>({
    baseUrl: apiOrigin,
    fetch: fetch ?? (async () => Response.json({}, { status })),
  });
  return {
    rest,
    projectReads: observeProjectReads(rest),
    readProject: (projectId: string) =>
      rest.GET("/v1/projects/{projectId}", { params: { path: { projectId } } }),
    readBuild: (buildId: string) =>
      rest.GET("/v1/projects/{projectId}/builds/{buildId}", {
        params: { path: { projectId, buildId } },
      }),
    replyWith(next: number) {
      status = next;
    },
  };
}

class Socket extends EventTarget {
  closes = 0;

  close() {
    this.closes += 1;
    this.dispatchEvent(new CloseEvent("close", { code: 1000 }));
  }
}

export function openProjectSocket(t: TestContext, rest = restFixture()) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sockets: Socket[] = [];
  const tab = new EventTarget();
  let visible = true;
  const live = createLiveClient({
    apiOrigin,
    openSocket: () => {
      const socket = new Socket();
      sockets.push(socket);
      return socket;
    },
    schedule: (delay, run) => {
      const timer = setTimeout(run, delay);
      return () => clearTimeout(timer);
    },
    visible: () => visible,
    onVisibilityChange: (update) => {
      tab.addEventListener("visibilitychange", update);
      return () => tab.removeEventListener("visibilitychange", update);
    },
    projectReads: rest.projectReads,
    random: () => 0,
  });
  function subscribe() {
    const leave = live.subscribe(projectId, { onState: () => undefined });
    t.after(leave);
    return leave;
  }
  const leave = subscribe();
  sockets[0].dispatchEvent(new Event("open"));
  return {
    leave,
    subscribe,
    sockets,
    readProject: rest.readProject,
    refuse() {
      sockets[0].dispatchEvent(new CloseEvent("close", { code: 4403 }));
    },
    show(next: boolean) {
      visible = next;
      tab.dispatchEvent(new Event("visibilitychange"));
    },
  };
}
