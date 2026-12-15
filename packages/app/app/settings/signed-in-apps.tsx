import { SettingsRoute } from "../../src/settings/layer-screen";

/** The signed-in apps pane as a durable route. */
export default function SignedInAppsSettings() {
  return <SettingsRoute pane="signed-in-apps" />;
}
