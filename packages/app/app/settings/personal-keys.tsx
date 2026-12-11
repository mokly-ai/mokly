import { SettingsRoute } from "../../src/settings/layer-screen";

/** The personal API keys pane as a durable route. */
export default function PersonalKeysSettings() {
  return <SettingsRoute pane="personal-keys" />;
}
