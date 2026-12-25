export default {
  title: "Example/Button",
  parameters: { __id: "ignored-meta-parameter" },
  render: () => <button type="button">Story</button>,
};

export const Primary = { name: "Collapsed" };
export const LargeButton = {};
export const Custom = { parameters: { __id: "published--custom" } };
export const PlusId = { parameters: { __id: "controls+compact--primary" } };
export const UnderscoreId = {
  parameters: { __id: "controls_compact--primary" },
};
export const EmptyId = { parameters: { __id: "" } };
export const TabId = { parameters: { __id: "controls\tcompact--primary" } };
export const LineFeedId = {
  parameters: { __id: "controls\ncompact--primary" },
};
export const CarriageReturnId = {
  parameters: { __id: "controls\rcompact--primary" },
};
export const TrailingControlId = {
  parameters: { __id: "controls--primary\u0001" },
};
export const AccentId = { parameters: { __id: "contrôles--première" } };

const computedId = "computed--id";
export const Computed = { parameters: { __id: computedId } };
