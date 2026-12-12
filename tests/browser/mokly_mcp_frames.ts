import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { VIEWER_DIRECTORY, type CatalogueReadModel } from "@mokly/model";

/** The path of the one screen of the catalogue. */
export const SCRIPTED_SCREEN = "frames/scripted";

/** The paths under which each script of the document asks for its own path. */
export const BEACON = "/beacon/";

/** A content ID of 64 hexadecimal digits. */
const hash = (number: number): string => number.toString(16).padStart(64, "0");

/** A valid catalogue index of one light screen, while Changes is pending. */
const INDEX: CatalogueReadModel = {
  schemaVersion: 11,
  identity: { id: hash(1), title: "Mokly" },
  deploymentId: hash(2),
  revision: 1,
  changesStatus: "pending",
  comparisonUrl: null,
  tree: [
    {
      kind: "folder",
      path: "frames",
      title: "Frames",
      children: [{ kind: "entry", path: SCRIPTED_SCREEN }],
    },
  ],
  screens: [
    {
      kind: "screen",
      path: SCRIPTED_SCREEN,
      detailId: hash(3),
      title: "Scripted frames",
      tags: [],
      details: {
        sourcePath: "specs/frames/scripted.screen.html",
      },
      changes: { status: "pending" },
      colorSchemes: ["light"],
      views: [
        {
          viewport: "mobile",
          colorScheme: "light",
          comparison: { status: "pending" },
        },
        {
          viewport: "desktop",
          colorScheme: "light",
          comparison: { status: "pending" },
        },
      ],
      useCasePaths: [],
    },
  ],
  pages: [],
  documents: [],
  useCases: [],
  components: [],
  removedEntries: [],
};

/** A script that asks the server for `path` and waits for the answer. */
function ask(path: string): string {
  return `const request = new XMLHttpRequest(); request.open('GET', '${path}', false); request.send();`;
}

/**
 * The document of the screen: a script at its top level, a frame from
 * another site, and a frame of the same site that the sandbox gives its own
 * origin. Each script asks with a synchronous request, so the server has its
 * request before the frame and the document finish their load.
 */
function screenDocument(port: number): string {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Scripted frames</title></head>
  <body>
    <p>No script of this document runs.</p>
    <script>${ask(`${BEACON}top`)}</script>
    <iframe src="http://localhost:${port}/frame.html"></iframe>
    <iframe sandbox="allow-scripts" srcdoc="<p>Sandboxed frame</p><script>${ask(`http://127.0.0.1:${port}${BEACON}srcdoc`)}</script>"></iframe>
  </body>
</html>`;
}

/** The document of the frame from another site. */
const FRAME_DOCUMENT = `<!doctype html>
<p>Frame from another site</p>
<script>${ask(`${BEACON}cross-site`)}</script>`;

/** The headers of an HTML answer. */
const HTML = { "content-type": "text/html; charset=utf-8" };

/** The 404 answer of serve for a path that its catalogue does not hold. */
const NOT_FOUND = JSON.stringify({
  code: "not-found",
  message: "The requested file was not found.",
});

/**
 * A small serve of one screen whose document holds scripts in each of its
 * frames. It answers the catalogue index, the document of the frame from
 * another site, and each beacon. It answers each other path with the
 * document of the screen. It keeps the path of each request in order.
 */
export class ScriptedFramesServe {
  /** The path of each request, in the order of arrival. */
  readonly requests: string[] = [];
  readonly #server: Server;
  readonly #goneAfterFirst: boolean;
  #documentRequests = 0;

  private constructor(server: Server, goneAfterFirst: boolean) {
    this.#server = server;
    this.#goneAfterFirst = goneAfterFirst;
  }

  /**
   * Listen on a free port of 127.0.0.1. With `goneAfterFirst`, only the first
   * request for the document of the screen gets it. Each later request gets
   * the 404 answer of serve, as when serve publishes a catalogue without the
   * screen between two requests, while its index stays the same.
   */
  static async start({
    goneAfterFirst = false,
  } = {}): Promise<ScriptedFramesServe> {
    const server = createServer();
    const serve = new ScriptedFramesServe(server, goneAfterFirst);
    server.on("request", (request, response) => {
      const path = request.url ?? "/";
      serve.requests.push(path);
      if (path.startsWith(BEACON)) {
        response.writeHead(204).end();
      } else if (path === `/${VIEWER_DIRECTORY}/index.json`) {
        response
          .writeHead(200, { "content-type": "application/json" })
          .end(JSON.stringify(INDEX));
      } else if (path === "/frame.html") {
        response.writeHead(200, HTML).end(FRAME_DOCUMENT);
      } else if (serve.#gone()) {
        response
          .writeHead(404, { "content-type": "application/json; charset=utf-8" })
          .end(NOT_FOUND);
      } else {
        response.writeHead(200, HTML).end(screenDocument(serve.port));
      }
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    return serve;
  }

  /**
   * Count one request for the document of the screen, and tell whether serve
   * no longer has it.
   */
  #gone(): boolean {
    this.#documentRequests += 1;
    return this.#goneAfterFirst && this.#documentRequests > 1;
  }

  /** The port that the server listens on. */
  get port(): number {
    const address: AddressInfo | string | null = this.#server.address();
    if (address === null || typeof address === "string")
      throw new Error("The scripted frames serve listens on no port");
    return address.port;
  }

  /** The origin of the server, as `MOKLY_SERVE_ORIGIN` names it. */
  get origin(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  /** Stop listening, and end each open connection. */
  async close(): Promise<void> {
    this.#server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      this.#server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}
