import { api, correlationHeader, expectBody } from "../api/client";
import type {
  OperatorOverview,
  OperatorUserDetail,
  OperatorUserPage,
  OperatorWorkspaceDetail,
  OperatorWorkspacePage,
} from "../api/types";

/**
 * Which page of a list to read: the search as the address holds it, and the
 * cursor of the page before. A blank search reads every record, as the API
 * treats it, so it is not sent.
 */
export interface OperatorListQuery {
  search?: string;
  cursor?: string;
}

function listQuery({ search, cursor }: OperatorListQuery) {
  return {
    ...(search === undefined || search.trim() === "" ? {} : { search }),
    ...(cursor === undefined ? {} : { cursor }),
  };
}

/** The overview of every tenant. */
export function readOperatorOverview(): Promise<OperatorOverview> {
  return expectBody((id) =>
    api.GET("/v1/operator/overview", { headers: correlationHeader(id) }),
  );
}

/** One page of every account, newest first. */
export function listOperatorUsers(
  query: OperatorListQuery,
): Promise<OperatorUserPage> {
  return expectBody((id) =>
    api.GET("/v1/operator/users", {
      params: { query: listQuery(query) },
      headers: correlationHeader(id),
    }),
  );
}

/** One account, by its ID. */
export function readOperatorUser(userId: string): Promise<OperatorUserDetail> {
  return expectBody((id) =>
    api.GET("/v1/operator/users/{userId}", {
      params: { path: { userId } },
      headers: correlationHeader(id),
    }),
  );
}

/** One page of every workspace, newest first. */
export function listOperatorWorkspaces(
  query: OperatorListQuery,
): Promise<OperatorWorkspacePage> {
  return expectBody((id) =>
    api.GET("/v1/operator/workspaces", {
      params: { query: listQuery(query) },
      headers: correlationHeader(id),
    }),
  );
}

/** One workspace, by its ID. */
export function readOperatorWorkspace(
  workspaceId: string,
): Promise<OperatorWorkspaceDetail> {
  return expectBody((id) =>
    api.GET("/v1/operator/workspaces/{workspaceId}", {
      params: { path: { workspaceId } },
      headers: correlationHeader(id),
    }),
  );
}
