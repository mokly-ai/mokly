import type { SessionIssued } from "../../api/types";

export function session(
  githubConnected: boolean,
  csrfToken = "csrf",
): SessionIssued["session"] {
  return {
    user: {
      id: "01994f10-0000-7000-8000-000000000011",
      name: "person@example.com",
      email: "person@example.com",
      githubConnected,
      githubTokenUsable: githubConnected,
    },
    csrfToken,
    workspaceIds: [],
  };
}
