/**
 * The pixels that a page paints during the switch between two screens. A
 * test takes pictures of a frame with Chromium's screencast and screenshots,
 * then counts the pixels that change between two pictures or the dark pixels
 * of text in one.
 */

import type { Locator, Page } from "@playwright/test";

/** Run `read` on PNG pictures in a blank page of the browser. */
async function readPictures(
  page: Page,
  pictures: readonly string[],
  clip: Clip | undefined,
  read: "changed" | "ink",
  size?: { width: number; height: number } | null,
): Promise<number[]> {
  const blank = await page.context().newPage();
  try {
    return await blank.evaluate(
      async ({ clip, pictures, read, size }) => {
        const pixels = async (data: string) => {
          const image = await createImageBitmap(
            await (await fetch(`data:image/png;base64,${data}`)).blob(),
          );
          if (
            size &&
            (image.width !== size.width || image.height !== size.height)
          )
            return undefined;
          const box = clip ?? {
            x: 0,
            y: 0,
            width: image.width,
            height: image.height,
          };
          const canvas = new OffscreenCanvas(box.width, box.height);
          const context = canvas.getContext("2d")!;
          context.drawImage(image, -box.x, -box.y);
          return context.getImageData(0, 0, box.width, box.height).data;
        };
        const all = await Promise.all(pictures.map(pixels));
        if (read === "ink")
          return all.map((data) => {
            // A picture at another size than the page's, which a screenshot
            // leaves behind, is no picture of the page.
            if (!data) return Number.NaN;
            let ink = 0;
            for (let index = 0; index < data.length; index += 4)
              if (data[index]! < 200) ink += 1;
            return ink;
          });
        const [a, b] = all;
        if (!a || !b || a.length !== b.length)
          return [Number.POSITIVE_INFINITY];
        let changed = 0;
        for (let index = 0; index < a.length; index += 4)
          for (let channel = 0; channel < 4; channel += 1)
            if (Math.abs(a[index + channel]! - b[index + channel]!) > 24) {
              changed += 1;
              break;
            }
        return [changed];
      },
      { clip, pictures, read, size },
    );
  } finally {
    await blank.close();
  }
}

/** A box in CSS pixels of the page. */
export interface Clip {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The count of pixels that differ between two PNG pictures of one size by
 * more than an edge blend: a raster of a frame's layer can blend the edge
 * pixels of a shape a few levels differently, which is no change on screen.
 * A blank page differs over most of its pixels.
 */
export async function changedPixels(
  page: Page,
  before: Buffer,
  after: Buffer,
): Promise<number> {
  const [changed] = await readPictures(
    page,
    [before.toString("base64"), after.toString("base64")],
    undefined,
    "changed",
  );
  return changed!;
}

/** The box inside `frame`'s edge, whose last pixel blends with its surface. */
export async function frameClip(frame: Locator): Promise<Clip> {
  const box = await frame.boundingBox();
  if (!box) throw new Error("No frame box");
  return {
    x: Math.round(box.x) + 2,
    y: Math.round(box.y) + 2,
    width: Math.round(box.width) - 4,
    height: Math.round(box.height) - 4,
  };
}

/** Wait until the page has drawn two more frames. */
export function nextPaint(page: Page): Promise<void> {
  return page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
}

/**
 * The pictures that the page paints while `act` runs, from Chromium's
 * screencast, which sends each painted frame of the page. A screenshot
 * changes the page's metrics for a moment, so `act` takes one through
 * `paused`, which stops the screencast meanwhile.
 */
export async function recordPaint(
  page: Page,
  act: (paused: <T>(run: () => Promise<T>) => Promise<T>) => Promise<void>,
): Promise<string[]> {
  const session = await page.context().newCDPSession(page);
  const pictures: string[] = [];
  session.on("Page.screencastFrame", (frame) => {
    pictures.push(frame.data);
    void session
      .send("Page.screencastFrameAck", { sessionId: frame.sessionId })
      .catch(() => undefined);
  });
  const start = () =>
    session.send("Page.startScreencast", { everyNthFrame: 1, format: "png" });
  const paused = async <T>(run: () => Promise<T>): Promise<T> => {
    await session.send("Page.stopScreencast");
    try {
      return await run();
    } finally {
      await start();
    }
  };
  await start();
  try {
    await act(paused);
  } finally {
    await session.send("Page.stopScreencast").catch(() => undefined);
    await session.detach().catch(() => undefined);
  }
  return pictures;
}

/**
 * For each picture, the count of pixels in `clip` darker than a light page's
 * surface. A light page with text has hundreds; a blank one has none. A
 * picture at another size than the page's counts as `NaN`.
 */
export function inkIn(
  page: Page,
  pictures: readonly string[],
  clip: Clip,
): Promise<number[]> {
  return readPictures(page, pictures, clip, "ink", page.viewportSize());
}
