import { api } from "../api/client";

export type ProjectReadListener = (
  projectId: string,
  requestNumber: number,
) => void;

export interface ProjectReads {
  listen: (read: ProjectReadListener) => () => void;
  /** The number of the latest request sent through this client. */
  sent: () => number;
}

const projectPath = "/v1/projects/{projectId}";

/** Report each successful project GET with the number assigned when it was sent. */
export function observeProjectReads(
  client: Pick<typeof api, "use">,
): ProjectReads {
  const listeners = new Set<ProjectReadListener>();
  const pending = new Map<string, number>();
  let sent = 0;
  client.use({
    onRequest({ id }) {
      sent += 1;
      pending.set(id, sent);
    },
    onResponse({ id, request, response, schemaPath, params }) {
      const requestNumber = pending.get(id);
      pending.delete(id);
      const projectId = params.path?.projectId;
      if (
        requestNumber !== undefined &&
        request.method === "GET" &&
        response.ok &&
        (schemaPath === projectPath ||
          schemaPath.startsWith(`${projectPath}/`)) &&
        typeof projectId === "string"
      ) {
        for (const read of listeners) read(projectId, requestNumber);
      }
    },
    onError({ id }) {
      pending.delete(id);
    },
  });
  return {
    listen(read) {
      listeners.add(read);
      return () => {
        listeners.delete(read);
      };
    },
    sent: () => sent,
  };
}

/** Observe the project reads of the app's shared API client. */
export const projectReads = observeProjectReads(api);
