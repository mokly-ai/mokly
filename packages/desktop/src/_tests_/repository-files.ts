import assert from "node:assert/strict";

export function memoryFiles() {
  const contents = new Map<string, string>();
  return {
    contents,
    async read(path: string) {
      const text = contents.get(path);
      if (text === undefined)
        throw Object.assign(new Error("missing"), { code: "ENOENT" });
      return text;
    },
    async write(path: string, text: string) {
      contents.set(path, text);
    },
    async rename(from: string, to: string) {
      const text = contents.get(from);
      assert.ok(text !== undefined);
      contents.set(to, text);
      contents.delete(from);
    },
    async remove(path: string) {
      contents.delete(path);
    },
  };
}
