import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

import { fixture } from "../publish";

export const startDocumentPath =
  "/static/mokly-generated/start/index.desktop.html";
export const screenImagePath = "/mokly-viewer/client/brand.svg";
export const screenImageAlt = "Mokly mark";

const addScreenImage = String.raw`
import io, sys, tarfile

source, destination, screen_path, image_path, image_alt = sys.argv[1:]
with tarfile.open(source, mode="r:gz") as original, \
     tarfile.open(destination, mode="w:gz", format=tarfile.USTAR_FORMAT) as updated:
    for member in original:
        if not member.isfile():
            continue
        content = original.extractfile(member).read()
        if member.name == screen_path:
            image = f'<img src="{image_path}" alt="{image_alt}">\n'.encode()
            content = content.replace(b"</main>", image + b"</main>", 1)
            member.size = len(content)
        updated.addfile(member, io.BytesIO(content))
`;

/** Give Start an image from the pinned publication. The publish helper updates the inventory. */
export function embeddedAccessFixture(path: string): string {
  mkdirSync(dirname(path), { recursive: true });
  execFileSync("python3", [
    "-c",
    addScreenImage,
    fixture,
    path,
    startDocumentPath.slice(1),
    screenImagePath,
    screenImageAlt,
  ]);
  return path;
}
