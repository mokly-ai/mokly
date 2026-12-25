/**
 * A picture file as the app draws it: a scaled copy at a `data:` address, the
 * one kind of picture address that the app's content security policy allows.
 */
export interface Picture {
  address: string;
  /** The size of the scaled copy, in pixels. */
  width: number;
  height: number;
}

/** The longest edge of the picture on a chip, and in the larger view. */
export const chipEdge = 256;
export const viewEdge = 2_048;

/** A copy of the picture no longer than `edge`, or a failure to decode it. */
export async function scaledPicture(
  file: Blob,
  edge: number,
): Promise<Picture> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("no canvas to draw the picture on");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { width, height } = canvas;
    return { address: canvas.toDataURL("image/webp", 0.9), width, height };
  } finally {
    bitmap.close();
  }
}
