// Drafts of the agent flow with Conductive's layout and Mokly's own styles.
// Each draft edits a built Mokly viewer mockup in the browser.
// Usage: node v3-drafts.mjs {mokly-static} {out-dir}
import { chromium } from "playwright";

const [, , root, out] = process.argv;
const page = (path) =>
  `file://${root}/static/mokly-generated/product/viewer/standalone${path ? `/${path}` : ""}/index.desktop.html`;

// Everything below runs in the page.
const kit = () => {
  const C = {
    ink: "#0d1410", muted: "#626a64", faint: "#8b928c", line: "#e1e4de", surface: "#f7f8f5",
    track: "#f1f2ee", green: "#109f5c", amber: "#a0670f", add: "#0f7a47", del: "#b42318",
    font: "Geist, ui-sans-serif, system-ui, sans-serif",
    mono: "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  };
  const svg = (paths, size = 14, width = 1.6) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" style="flex:none">${paths}</svg>`;
  const I = {
    chat: svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
    history: svg('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>', 15),
    plus: svg('<path d="M12 5v14M5 12h14"/>', 15, 1.8),
    x: svg('<path d="M18 6 6 18M6 6l12 12"/>', 12, 1.8),
    branch: svg('<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="7" r="2"/><path d="M6 7v10"/><path d="M18 9a9 9 0 0 1-9 9"/>', 14),
    chevron: svg('<path d="m6 9 6 6 6-6"/>', 12, 1.8),
    right: svg('<path d="m9 18 6-6-6-6"/>', 12, 1.8),
    down: svg('<path d="m6 9 6 6 6-6"/>', 12, 1.8),
    clip: svg('<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>', 15),
    file: svg('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>', 13),
    edit: svg('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M10.4 12.6a2 2 0 1 1 3 3L8 21l-4 1 1-4Z"/>', 13),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>', 13),
    term: svg('<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>', 13),
    eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>', 13),
    up: svg('<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>', 14, 1.8),
    enter: svg('<path d="M20 4v7a4 4 0 0 1-4 4H4"/><path d="m9 10-5 5 5 5"/>', 13, 1.8),
    stop: svg('<rect x="6" y="6" width="12" height="12" rx="1.5"/>', 12, 1.8),
    spark: svg('<path d="M9.94 14.06 4 20M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>', 20, 1.5),
    check: svg('<path d="M20 6 9 17l-5-5"/>', 12, 2),
  };
  const spinner = (s = 11) =>
    `<span style="display:inline-block;width:${s}px;height:${s}px;border:1.6px solid ${C.faint};border-top-color:transparent;border-radius:50%;flex:none"></span>`;
  window.C = C;
  window.I = I;

  window.swap = (from, to) => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.includes(from)) n.nodeValue = n.nodeValue.replace(from, to);
  };

  // The bar: no Agent control, and + joined to the branch selector.
  window.bar = ({ branch, state, dot, plus = true }) => {
    document.querySelectorAll(".fo-bar-agent-label, .fo-bar-agent-glyph").forEach((e) => e.remove());
    swap("calummoore/sydney-v1", branch);
    const detail = document.querySelector(".fo-top-state-detail");
    if (detail) detail.textContent = state;
    const d = document.querySelector(".fo-top-state [data-testid='firna-status-dot'] .firna-view");
    if (d && dot) d.style.backgroundColor = dot;
    if (!plus) return;
    const wrap = document.querySelector(".fo-canvas-pill.fo-full-bar-only");
    wrap.style.borderTopRightRadius = "0";
    wrap.style.borderBottomRightRadius = "0";
    wrap.insertAdjacentHTML(
      "afterend",
      `<span title="New branch" style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;margin-left:-1px;border:1px solid ${C.line};border-radius:0 8px 8px 0;background:${C.surface};color:${C.ink}">${I.plus}</span>`,
    );
    wrap.parentElement.style.display = "inline-flex";
  };

  // The right panel: 440px wide, and its body replaced.
  window.panel = (html) => {
    const float = document.querySelector(".mbk-panel-tabs").closest(".mbk-float");
    float.style.width = "440px";
    const head = float.querySelector(".mbk-float-head");
    [...float.children].forEach((c) => c !== head && (c.style.display = "none"));
    head.insertAdjacentHTML("afterend", `<div style="display:flex;flex-direction:column;flex:1;min-height:0;font-family:${C.font};color:${C.ink}">${html}</div>`);
    float.style.display = "flex";
    float.style.flexDirection = "column";
  };
  window.noAgentTab = () => {
    const tab = [...document.querySelectorAll(".mbk-panel-tab")].find((t) => t.textContent.trim() === "Agent");
    tab?.remove();
  };

  // Parts of the Agent tab.
  window.tabs = (list) => {
    const items = list
      .map((t) => {
        const on = t.active;
        const icon = t.spin ? spinner(11) : I.chat;
        return `<span style="display:inline-flex;align-items:center;gap:7px;height:28px;padding:0 9px;border-radius:6px;white-space:nowrap;max-width:170px;font-size:12.5px;font-weight:${on ? 600 : 500};color:${on ? C.ink : C.muted};${on ? `background:#fff;box-shadow:0 0 0 1px ${C.line}, 0 1px 2px rgba(13,20,16,.06)` : ""}"><span style="display:flex;color:${on ? C.ink : C.faint}">${icon}</span><span style="overflow:hidden;text-overflow:ellipsis">${t.title}</span>${on ? `<span style="display:flex;color:${C.faint};margin-left:2px">${I.x}</span>` : ""}</span>`;
      })
      .join("");
    return `<div style="display:flex;align-items:center;gap:2px;padding:6px 8px;border-bottom:1px solid ${C.line};background:${C.surface}">${items}<span style="flex:1"></span><span title="New session" style="display:flex;padding:6px;color:${C.muted}">${I.plus}</span><span title="Session history" style="display:flex;padding:6px;color:${C.muted}">${I.history}</span></div>`;
  };
  window.branchLine = (from, commits) =>
    `<div style="display:flex;align-items:center;gap:6px;padding:8px 16px;border-bottom:1px solid ${C.line};font-size:12px;color:${C.muted}"><span style="display:flex">${I.branch}</span><span>From <span style="font-family:${C.mono};color:${C.ink}">${from}</span></span><span style="margin-left:auto">${commits}</span></div>`;
  window.log = (html) => `<div style="flex:1;min-height:0;overflow:hidden;padding:16px 16px 8px;display:flex;flex-direction:column;gap:12px">${html}</div>`;
  window.bubble = (text) =>
    `<div style="align-self:flex-end;max-width:300px;background:${C.ink};color:#fff;border-radius:14px;padding:10px 14px;font-size:13px;line-height:19px">${text}</div>`;
  window.text = (html) => `<div style="font-size:13px;line-height:20px">${html}</div>`;
  window.fold = (label, open, rows = []) => {
    const icons = `<span style="display:inline-flex;gap:5px;color:${C.faint};margin-left:6px">${I.file}${I.search}${I.edit}${I.term}${I.eye}</span>`;
    const body = open
      ? `<div style="margin:6px 0 0 6px;padding-left:12px;border-left:1px solid ${C.line};display:grid;gap:7px">${rows
          .map(([icon, verb, arg, tail]) => `<div style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:${C.ink};white-space:nowrap;overflow:hidden"><span style="display:flex;color:${C.faint}">${I[icon]}</span><span style="font-weight:500">${verb}</span><span style="font-family:${C.mono};font-size:11.5px;color:${C.muted};overflow:hidden;text-overflow:ellipsis">${arg}</span>${tail ?? ""}</div>`)
          .join("")}</div>`
      : "";
    return `<div><div style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:${C.muted}"><span style="display:flex">${open ? I.down : I.right}</span>${label}${icons}</div>${body}</div>`;
  };
  window.working = (secs) => `<div style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:${C.ink}">${spinner(11)}<span style="font-weight:500">Working</span><span style="font-family:${C.mono};font-size:11.5px;color:${C.muted}">${secs}</span></div>`;
  window.steps = (title, rows) =>
    `<div><div style="display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border-radius:8px;background:${C.track};font-size:13px;font-weight:600">${spinner(12)}${title}</div><div style="display:grid;gap:6px;margin-top:10px;padding-left:4px">${rows
      .map(([state, t]) => `<div style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:${state === "todo" ? C.faint : C.ink}"><span style="display:flex;width:12px;color:${C.green}">${state === "done" ? I.check : state === "now" ? spinner(10) : `<span style="width:8px;height:8px;border:1.4px solid ${C.line};border-radius:50%"></span>`}</span>${t}</div>`)
      .join("")}</div></div>`;
  window.chips = (time, files) =>
    `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px"><span style="font-family:${C.mono};font-size:11.5px;color:${C.muted};margin-right:2px">${time}</span>${files
      .map(([name, add, del]) => `<span style="display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 8px;border:1px solid ${C.line};border-radius:6px;font-size:12px;background:#fff"><span style="display:flex;color:${C.faint}">${I.file}</span>${name}<span style="font-family:${C.mono};font-size:11px;color:${C.add}">+${add}</span><span style="font-family:${C.mono};font-size:11px;color:${C.del}">−${del}</span></span>`)
      .join("")}</div>`;
  window.composer = ({ placeholder, running }) =>
    `<div style="padding:10px 16px 16px"><div style="border:1px solid ${C.line};border-radius:10px;background:#fff;padding:10px 12px 8px;box-shadow:0 1px 2px rgba(13,20,16,.04)"><div style="height:44px;font-size:13px;color:${C.faint}">${placeholder}</div><div style="display:flex;align-items:center;gap:10px;color:${C.muted}"><span style="display:flex">${I.clip}</span><span style="display:inline-flex;align-items:center;gap:4px;font-size:12px"><span style="color:${C.ink};font-weight:500">Opus 5.5</span>High${I.chevron}</span><span style="flex:1"></span>${running ? `<span style="display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:1px solid ${C.line};border-radius:8px;font-size:12px;font-weight:600;color:${C.ink}">${I.stop}Stop</span>` : ""}<span style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border:1px solid ${C.line};border-radius:8px;color:${C.ink}">${I.up}</span></div></div></div>`;
  window.empty = (title, detail) =>
    `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:0 40px;text-align:center"><span style="display:flex;color:${C.muted}">${I.spark}</span><span style="font-size:14px;font-weight:600">${title}</span><span style="font-size:12.5px;line-height:18px;color:${C.muted}">${detail}</span></div>`;

  // Canvas marks.
  window.chip = (label, color) => {
    const c = [...document.querySelectorAll("span,div")].find((e) => e.textContent === "Changed" && e.childElementCount === 0 && e.getBoundingClientRect().left > 280);
    c.insertAdjacentHTML("afterend", `<span style="display:inline-flex;align-items:center;gap:6px;margin-left:6px;padding:2px 8px;border-radius:6px;font:600 12px ${C.font};color:${color};background:${color}14;border:1px solid ${color}40"><span style="width:6px;height:6px;border-radius:50%;background:${color}"></span>${label}</span>`);
  };
  window.dim = (label) => document.body.insertAdjacentHTML("beforeend", `<div style="position:fixed;left:262px;top:48px;width:730px;height:852px;background:rgba(247,248,245,.6);z-index:20;display:flex;justify-content:center;padding-top:16px"><span style="align-self:flex-start;display:inline-flex;align-items:center;gap:8px;font:500 12px ${C.font};color:${C.ink};background:#fff;border:1px solid ${C.line};border-radius:999px;padding:6px 12px">${spinner(10)}${label}</span></div>`);
  window.modal = (html) => document.body.insertAdjacentHTML("beforeend", `<div style="position:fixed;inset:0;z-index:50;background:rgba(13,20,16,.28);display:flex;align-items:flex-start;justify-content:center;padding-top:150px;font-family:${C.font};color:${C.ink}">${html}</div>`);
  window.draft = () => document.body.insertAdjacentHTML("beforeend", `<div style="position:fixed;left:12px;bottom:12px;z-index:99;font:700 12px/16px system-ui;background:#b45309;color:#fff;padding:4px 8px;border-radius:6px">DRAFT · not a reviewed mockup</div>`);
};

const BRANCH = "calummoore/lisbon-7k2q";
const FROM = "calummoore/sydney-v1";
const ASK = "Make the hero's Get started button primary, and a little wider";

const newBranchDialog = (picker) => {
  const control = `<span style="display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 9px;border:1px solid ${C.line};border-radius:8px;font-size:12.5px;font-weight:500;background:#fff">${I.branch}<span style="font-family:${C.mono};font-size:12px">calummoore/sydney-v1</span>${I.chevron}</span>`;
  const row = (name, meta, on) => `<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:6px;${on ? `background:${C.track}` : ""}"><span style="font-family:${C.mono};font-size:12px;flex:1">${name}</span><span style="font-size:11.5px;color:${C.muted}">${meta}</span><span style="display:flex;width:12px;color:${C.green}">${on ? I.check : ""}</span></div>`;
  const list = picker
    ? `<div style="position:absolute;left:12px;top:46px;width:330px;background:#fff;border:1px solid ${C.line};border-radius:10px;box-shadow:0 12px 32px rgba(13,20,16,.16);padding:8px">
        <div style="padding:2px 8px 6px;font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:${C.muted}">Start from</div>
        <div style="display:flex;align-items:center;gap:8px;height:30px;margin:0 0 6px;padding:0 9px;border:1px solid ${C.line};border-radius:8px;background:${C.surface};font-size:12.5px;color:${C.faint}">${I.search}Search branches</div>
        ${row("calummoore/sydney-v1", "This branch", true)}${row("main", "Default")}${row("alex/pricing-copy", "40m")}${row("calummoore/checkout-v2", "2h")}${row("priyaraman/dark-mode", "1d")}
      </div>`
    : "";
  modal(`<div style="position:relative;width:620px;background:#fff;border-radius:12px;box-shadow:0 24px 60px rgba(13,20,16,.25)">
      <div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid ${C.line}">${control}<span style="font-size:12px;color:${C.muted}">→ new branch <span style="font-family:${C.mono}">calummoore/lisbon-7k2q</span></span><span style="margin-left:auto;font-size:12.5px;font-weight:500;color:${C.muted}">Mokly Cloud</span></div>
      <div style="height:116px;padding:14px 16px;font-size:13.5px;line-height:20px;color:${picker ? C.faint : C.ink}">${picker ? "Describe a change" : "Make the hero's Get started button primary, and a little wider"}</div>
      <div style="display:flex;align-items:center;gap:10px;padding:8px 12px 12px;color:${C.muted}"><span style="display:flex">${I.clip}</span><span style="display:inline-flex;align-items:center;gap:4px;font-size:12px"><span style="color:${C.ink};font-weight:500">Opus 5.5</span>High${I.chevron}</span><span style="flex:1"></span><span style="display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:8px;background:${C.green};color:#fff;font-size:12.5px;font-weight:600">Create${I.enter}</span></div>
      ${list}
    </div>`);
};

const drafts = [
  {
    name: "1-branch-sessions",
    from: "agent",
    run: () => {
      bar({ branch: "calummoore/lisbon-7k2q", state: "Live", dot: C.green });
      chip("Live", C.green);
      for (const b of document.querySelectorAll("button")) if (b.textContent.startsWith("Publish")) b.remove();
      panel(
        tabs([{ title: "Wider hero button", active: true }, { title: "Dark mode check" }]) +
          branchLine("calummoore/sydney-v1", "1 commit") +
          log(
            bubble("Make the hero's Get started button primary, and a little wider") +
              fold("7 tool calls, 2 messages", false) +
              text("Done. The hero's Get started button is now primary and 160 px wide.<ul style='margin:6px 0 0;padding-left:18px'><li>Changed the button's tone in <code style='font-family:" + C.mono + ";font-size:12px'>src/screens/home.tsx</code>.</li><li>Widened <code style='font-family:" + C.mono + ";font-size:12px'>.hero-action</code> from 128 px to 160 px.</li><li>Checked Home in light and dark.</li><li>Committed and pushed calummoore/lisbon-7k2q.</li></ul>") +
              chips("1m 48s", [["home.tsx", 1, 1], ["hero.css", 1, 1]]),
          ) +
          composer({ placeholder: "Message Claude" }),
      );
    },
  },
  {
    name: "2-new-branch",
    from: "agent/empty",
    run: () => {
      bar({ branch: "calummoore/sydney-v1", state: "Ready" });
      panel(tabs([{ title: "Hero button primary", active: true }]) + log(bubble("Make the hero button primary") + fold("5 tool calls, 1 message", false) + text("Done. The hero button is primary now.")) + composer({ placeholder: "Message Claude" }));
    },
    after: newBranchDialog,
    afterArg: false,
  },
  {
    name: "3-start-from",
    from: "agent/empty",
    run: () => {
      bar({ branch: "calummoore/sydney-v1", state: "Ready" });
      panel(tabs([{ title: "Hero button primary", active: true }]) + log(bubble("Make the hero button primary") + fold("5 tool calls, 1 message", false) + text("Done. The hero button is primary now.")) + composer({ placeholder: "Message Claude" }));
    },
    after: newBranchDialog,
    afterArg: true,
  },
  {
    name: "4-starting",
    from: "agent/ready",
    run: () => {
      bar({ branch: "calummoore/lisbon-7k2q", state: "Starting", dot: C.faint });
      dim("Screens of calummoore/sydney-v1 until the live screens start");
      panel(
        tabs([{ title: "Wider hero button", active: true, spin: true }]) +
          branchLine("calummoore/sydney-v1", "No commits yet") +
          log(
            bubble("Make the hero's Get started button primary, and a little wider") +
              steps("Starting the sandbox", [
                ["done", "Created the branch calummoore/lisbon-7k2q"],
                ["now", "Cloning mokly-ai/mokly-cloud"],
                ["todo", "Installing dependencies"],
                ["todo", "Starting live screens"],
              ]),
          ) +
          composer({ placeholder: "Message Claude" }),
      );
    },
  },
  {
    name: "5-working",
    from: "agent/working",
    run: () => {
      bar({ branch: "calummoore/lisbon-7k2q", state: "Live", dot: C.green });
      chip("Live", C.green);
      panel(
        tabs([{ title: "Wider hero button", active: true, spin: true }]) +
          branchLine("calummoore/sydney-v1", "No commits yet") +
          log(
            bubble("Make the hero's Get started button primary, and a little wider") +
              text("I'll find the hero's Get started button first.") +
              fold("3 tool calls", true, [
                ["file", "Read", "src/screens/home.tsx"],
                ["file", "Read", "src/styles/hero.css"],
                ["edit", "Editing", "src/screens/home.tsx"],
              ]) +
              working("24s"),
          ) +
          composer({ placeholder: "Steer Claude while it works", running: true }),
      );
    },
  },
  {
    name: "6-new-session-same-branch",
    from: "agent",
    run: () => {
      bar({ branch: "calummoore/lisbon-7k2q", state: "Live", dot: C.green });
      chip("Live", C.green);
      for (const b of document.querySelectorAll("button")) if (b.textContent.startsWith("Publish")) b.remove();
      panel(
        tabs([{ title: "Wider hero button" }, { title: "Untitled", active: true }]) +
          branchLine("calummoore/sydney-v1", "1 commit") +
          empty("New session", "Claude works on calummoore/lisbon-7k2q, in the same sandbox as the other sessions of this branch.") +
          composer({ placeholder: "Message Claude" }),
      );
    },
  },
  {
    name: "7-no-github",
    from: "",
    run: () => {
      bar({ branch: "calummoore/sydney-v1", state: "Ready", plus: false });
      noAgentTab();
    },
  },
];

const browser = await chromium.launch();
for (const d of drafts) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(page(d.from), { waitUntil: "load" });
  await p.evaluate(kit);
  await p.evaluate(d.run);
  if (d.after) await p.evaluate(d.after, d.afterArg);
  await p.evaluate(() => draft());
  await p.screenshot({ path: `${out}/${d.name}.png` });
  await p.close();
  console.log(d.name);
}
await browser.close();
