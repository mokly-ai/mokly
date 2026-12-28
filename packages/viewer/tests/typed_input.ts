/**
 * Import this module first to type into text fields. React decides once, when
 * it loads, whether the document sends `input` events, and without a document
 * it never reports typed text.
 */

import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
await import("react-dom/client");
await GlobalRegistrator.unregister();
