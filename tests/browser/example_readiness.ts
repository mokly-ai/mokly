import { readEntryDetail, type CatalogueReadModel } from "@mokly/viewer";

import { familyDetailPath } from "../../packages/viewer/src/catalogue/delivery_paths.js";

/** Wait for the initial usage batch through publication events, without sleeps. */
export async function exampleReady(
  url: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<void> {
  const response = await request(`${url}/mokly-viewer/events`, { signal });
  if (!response.ok || !response.body)
    throw new Error("Example publication stream is unavailable");
  const stream = response.body.getReader();
  try {
    for (;;) {
      const index = (await (
        await request(`${url}/mokly-viewer/index.json`, { signal })
      ).json()) as CatalogueReadModel;
      let ready = !["pending", "preparing"].includes(index.changesStatus);
      for (const entry of [...index.screens, ...index.components]) {
        if (entry.variantOf !== undefined) continue;
        const file = readEntryDetail(
          await (
            await request(`${url}/${familyDetailPath(entry.path)}`, { signal })
          ).json(),
        );
        if (
          !("revision" in file) ||
          file.revision !== index.revision ||
          file.detailId !== entry.detailId
        )
          ready = false;
        for (const member of file.entries)
          for (const view of member.views) {
            if (view.usage.status === "unavailable")
              throw new Error(`Example render unavailable: ${member.path}`);
            if (view.usage.status === "pending") ready = false;
          }
      }
      if (ready) {
        if (index.changesStatus !== "unavailable")
          throw new Error("Shared example Changes must be unavailable");
        return;
      }
      if ((await stream.read()).done)
        throw new Error("Example publication stream ended before readiness");
    }
  } finally {
    await stream.cancel();
  }
}
