export default {
  title: "Example/Button",
  parameters: { __id: "ignored-meta-parameter" },
  render: () => <button type="button">Story</button>,
};

export const Primary = { name: "Collapsed" };
export const LargeButton = {};
export const Custom = { parameters: { __id: "published--custom" } };

const computedId = "computed--id";
export const Computed = { parameters: { __id: computedId } };
