import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { basename, extname, resolve, sep } from "node:path";
import process from "node:process";

import {
  appContentSecurityPolicy,
  hasAppAssetHash,
  IMMUTABLE_CACHE_CONTROL,
} from "./app-headers.mjs";

const root = resolve(process.env.MKC_APP_DIRECTORY ?? "/app/dist");
const config = JSON.parse(
  await readFile(
    process.env.MKC_APP_BUILD_CONFIG ?? "/app/build-config.json",
    "utf8",
  ),
);
for (const kind of ["api", "app"]) {
  const expected = process.env[`EXPO_PUBLIC_MKC_${kind.toUpperCase()}_ORIGIN`];
  if (expected && expected !== config[`${kind}Origin`]) {
    throw new Error(`The app image was built for a different ${kind} origin`);
  }
}
if (
  process.env.MKC_EXPECTED_REVISION &&
  process.env.MKC_EXPECTED_REVISION !== config.revision
) {
  throw new Error("The app image was built from a different revision");
}
await stat(resolve(root, "index.html"));

const contentSecurityPolicy = appContentSecurityPolicy(
  config.appOrigin,
  config.apiOrigin,
  config.catalogueBaseDomain,
);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
};

const server = createServer(async (request, response) => {
  response.setHeader("Content-Security-Policy", contentSecurityPolicy);
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Cache-Control", "no-store");
  if (!["GET", "HEAD"].includes(request.method)) {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  try {
    const path = decodeURIComponent(
      new URL(request.url, "http://localhost").pathname,
    );
    if (path === "/_health" || path === "/_config") {
      response.setHeader("Content-Type", "application/json");
      response.end(
        request.method === "HEAD"
          ? undefined
          : JSON.stringify(path === "/_health" ? { status: "ok" } : config),
      );
      return;
    }
    const exportPath = path;
    let file = resolve(root, `.${exportPath}`);
    if (
      exportPath.includes("\0") ||
      exportPath.includes("\\") ||
      (file !== root && !file.startsWith(root + sep))
    ) {
      response.writeHead(400).end();
      return;
    }
    let info;
    try {
      info = await stat(file);
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
    }
    if (!info?.isFile()) {
      if (extname(exportPath)) {
        response.writeHead(404).end();
        return;
      }
      file = resolve(root, "index.html");
      info = await stat(file);
    }
    response.setHeader(
      "Content-Type",
      types[extname(file)] ?? "application/octet-stream",
    );
    response.setHeader("Content-Length", info.size);
    response.setHeader(
      "Cache-Control",
      hasAppAssetHash(basename(file)) ? IMMUTABLE_CACHE_CONTROL : "no-cache",
    );
    if (request.method === "HEAD") {
      response.end();
    } else {
      createReadStream(file)
        .on("error", () => response.destroy())
        .pipe(response);
    }
  } catch (error) {
    response.writeHead(error instanceof URIError ? 400 : 500).end();
  }
});
server.requestTimeout = 10_000;
server.headersTimeout = 10_000;
server.listen(Number(process.env.PORT ?? "8080"), "0.0.0.0", () => {
  // Tests start the server on port 0 and wait for this line.
  process.stdout.write(
    `App server listening on port ${server.address().port}\n`,
  );
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 25_000).unref();
  });
}
