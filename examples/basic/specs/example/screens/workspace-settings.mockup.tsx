import { defineScreen, MockLink } from "@mokly/mokly";

import { settingsTools } from "../../../src/components/settings-tools/settings-tools.mokly.js";

export default defineScreen({
  title: "Workspace settings",
  description: "Find workspace settings and review notification options.",
  relatedDocs: ["examples/basic/specs/example/workspace-guide.md"],
  colorSchemes: ["light"],
  render: () => (
    <main>
      <style>{`.notification-setting:not(:has(input:checked)) p { display: none }`}</style>
      <h1>Workspace settings</h1>
      <settingsTools.Component moklyInstance="settings" showToolbar />
      <section className="notification-setting">
        <label>
          <input type="checkbox" defaultChecked /> Show notifications
        </label>
        <p>Workspace notifications are on.</p>
      </section>
      <details>
        <summary>Notification schedule</summary>
        <p>Notifications arrive on workdays.</p>
      </details>
      <MockLink to="example/components/action/disabled">
        See the disabled action
      </MockLink>
      <MockLink to="example/screens/details">Review catalogue details</MockLink>
    </main>
  ),
});
