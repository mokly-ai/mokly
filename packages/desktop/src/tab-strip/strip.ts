// The tab strip page. It draws the state that the shell sends and sends the
// reader's presses back; the shell owns the tabs.
{
  const bridge = window.moklyTabStrip;
  const strip = document.querySelector<HTMLElement>(".strip");
  const list = document.querySelector<HTMLElement>(".tabs");
  const items = new Map<number, HTMLElement>();

  const item = (id: number): HTMLElement => {
    const known = items.get(id);
    if (known) return known;
    const tab = document.createElement("div");
    tab.className = "tab";
    tab.setAttribute("role", "tab");
    const spinner = document.createElement("span");
    spinner.className = "spinner";
    spinner.setAttribute("aria-hidden", "true");
    const title = document.createElement("span");
    title.className = "title";
    const close = document.createElement("button");
    close.className = "close";
    close.type = "button";
    close.tabIndex = -1;
    close.textContent = "×";
    tab.append(spinner, title, close);
    // A browser selects a tab on press, so a re-draw cannot lose the click.
    tab.addEventListener("mousedown", (event) => {
      if (event.button === 0 && event.target !== close) bridge?.select(id);
    });
    tab.addEventListener("auxclick", (event) => {
      if (event.button === 1) bridge?.close(id);
    });
    tab.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") bridge?.select(id);
      if (event.key === "Delete") bridge?.close(id);
    });
    close.addEventListener("click", () => bridge?.close(id));
    items.set(id, tab);
    return tab;
  };

  document
    .querySelector(".new")
    ?.addEventListener("click", () => bridge?.open());

  bridge?.onState((state) => {
    strip?.classList.toggle("buttons", state.buttons);
    const shown = new Set(state.tabs.map(({ id }) => id));
    for (const [id, tab] of items) {
      if (!shown.has(id)) {
        tab.remove();
        items.delete(id);
      }
    }
    const drawn = state.tabs.map(({ id, title, loading }) => {
      const tab = item(id);
      const selected = id === state.active;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      tab.title = title;
      const [spinner, label, close] = tab.children;
      (spinner as HTMLElement).hidden = !loading;
      label.textContent = title;
      close.setAttribute("aria-label", `Close ${title}`);
      return tab;
    });
    list?.replaceChildren(...drawn);
  });
}
