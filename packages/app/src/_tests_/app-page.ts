/**
 * Give the happy-dom window an app address, so `appOrigin` reads a real origin
 * where a page composes an address from it. Import it after `./dom` and before
 * any module that loads `../config`, which reads the origin once.
 */
import type { DetachedWindowAPI } from "happy-dom";

declare const happyDOM: DetachedWindowAPI;

happyDOM.setURL("https://app.example.test/");
