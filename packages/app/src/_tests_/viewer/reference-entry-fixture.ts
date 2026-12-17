import type { TestContext } from "node:test";

import { act } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { Publication } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import type { ViewerEntry } from "../../viewer/entry";
import { configuration } from "../data/agent-fixtures";

import { branchRow, pullRow } from "./build-fixtures";
import { publication } from "./fixtures";

/** The pull request that a test's pull request address names. */
export const pullNumber = 14;

let nextProject = 0;

function page<T>(items: T[]) {
  return Response.json({ items, nextCursor: null });
}

function refKey(ref: PublicationRef): string {
  return ref.kind === "branch" ? "branch:" + ref.name : "pull:" + ref.number;
}

/**
 * The API of one project with ordinary branches and one pull request, on a
 * deployment that runs no branch sandboxes. Each reference's row names the
 * newest ready publication that the test published on it. Every read of a
 * reference list and of one publication is recorded in order. Every other
 * operation answers not found. The tab is visible.
 */
export function referenceEntryFixture(t: TestContext) {
  const projectId = "reference-project-" + ++nextProject;
  const saved = new Map<string, Publication>();
  const newest = new Map<string, string>();
  const branches = new Set<string>();
  const reads: string[] = [];
  t.mock.getter(document, "visibilityState", () => "visible");
  t.mock.timers.enable({ apis: ["setInterval"] });
  t.mock.method(globalThis, "WebSocket", function () {
    return Object.assign(new EventTarget(), { close: () => undefined });
  });
  const http: Middleware = {
    onRequest({ schemaPath, params }) {
      switch (schemaPath) {
        case "/v1/configuration":
          return Response.json(configuration({ branchSandboxes: false }));
        case "/v1/projects/{projectId}/branches":
          reads.push("branches");
          return page(
            [...branches].map((name) =>
              branchRow(name, {
                latestPublicationId:
                  newest.get(refKey({ kind: "branch", name })) ?? null,
              }),
            ),
          );
        case "/v1/projects/{projectId}/pull-requests":
          reads.push("pull-requests");
          return page([
            pullRow({
              number: pullNumber,
              latestPublicationId:
                newest.get(
                  refKey({ kind: "pull-request", number: pullNumber }),
                ) ?? null,
            }),
          ]);
        case "/v1/projects/{projectId}/publications/{publicationId}": {
          const id = String(params.path?.publicationId);
          reads.push("publication:" + id);
          const found = saved.get(id);
          return found
            ? Response.json(found)
            : Response.json(
                {
                  error: {
                    code: "not-found",
                    reason: "not-found",
                    message: "Not found.",
                  },
                },
                { status: 404 },
              );
        }
        default:
          return new Response(null, { status: 404 });
      }
    },
  };
  api.use(http);
  t.after(() => api.eject(http));

  return {
    projectId,
    reads,
    /** Publish a ready publication as the newest of `ref`. */
    publish(id: string, ref: PublicationRef): Publication {
      const branch = ref.kind === "branch" ? ref.name : pullRow().branch;
      branches.add(branch);
      const row = publication({
        id,
        projectId,
        branch,
        // Each publication's own commit, so the pill names which one shows.
        headSha: String(saved.size + 1).repeat(40),
        catalogueUrl: `https://p-${id}.catalogues.example`,
      });
      saved.set(id, row);
      newest.set(refKey(ref), id);
      if (ref.kind === "pull-request") {
        newest.set(refKey({ kind: "branch", name: branch }), id);
      }
      return row;
    },
    async tick(ms: number) {
      await act(async () => t.mock.timers.tick(ms));
    },
  };
}

/** The ID of the publication that an entry shows, or nothing. */
export function shownId(entry: ViewerEntry): string | undefined {
  return entry.kind === "publication" ? entry.publication.id : undefined;
}
