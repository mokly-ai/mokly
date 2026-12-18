import type { DetachedWindowAPI } from "happy-dom";

declare const happyDOM: DetachedWindowAPI;

// The app reads its public origin from the page once, as `config.ts` loads,
// so the page is on the app's origin before any product module loads.
happyDOM.setURL("https://app.example.test/");
