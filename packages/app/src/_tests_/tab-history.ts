/**
 * The history of a browser tab over the happy-dom window. happy-dom drops the
 * entries after the current one when a page replaces it, and a browser keeps
 * them. Import it after `./dom` and before any module that loads
 * `../navigation/address`, which wraps the operations of the history once.
 */
interface Entry {
  state: unknown;
  href: string;
}

const tab = window.history;
const show = tab.replaceState.bind(tab);
let entries: Entry[] = [{ state: tab.state, href: window.location.href }];
let index = 0;

function write(at: number, state: unknown, url?: string | URL | null): void {
  show(state, "", url);
  index = at;
  entries[index] = { state: tab.state, href: window.location.href };
}

/** Land on another entry in a later task, as a browser does. */
function step(delta: number): void {
  setTimeout(() => {
    const entry = entries.at(index + delta);
    if (index + delta < 0 || !entry) return;
    index += delta;
    show(entry.state, "", entry.href);
    window.dispatchEvent(new PopStateEvent("popstate", { state: entry.state }));
  });
}

Object.assign(tab, {
  pushState: (state: unknown, _title: string, url?: string | URL | null) => {
    entries = entries.slice(0, index + 1);
    write(index + 1, state, url);
  },
  replaceState: (state: unknown, _title: string, url?: string | URL | null) =>
    write(index, state, url),
  go: (delta = 0) => step(delta),
  back: () => step(-1),
  forward: () => step(1),
});
