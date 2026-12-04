import { api } from "../api/client";

type ProjectRead = (projectId: string) => void;

const projectPath = "/v1/projects/{projectId}";

/** Report each successful GET of a project or of a record under it. */
export function observeProjectReads(client: Pick<typeof api, "use">) {
  const listeners = new Set<ProjectRead>();
  client.use({
    onResponse({ request, response, schemaPath, params }) {
      const projectId = params.path?.projectId;
      if (
        request.method === "GET" &&
        response.ok &&
        (schemaPath === projectPath ||
          schemaPath.startsWith(`${projectPath}/`)) &&
        typeof projectId === "string"
      ) {
        for (const read of listeners) read(projectId);
      }
    },
  });
  return (read: ProjectRead) => {
    listeners.add(read);
    return () => {
      listeners.delete(read);
    };
  };
}

/** Listen for the project reads of the app's shared API client. */
export const onProjectRead = observeProjectReads(api);
