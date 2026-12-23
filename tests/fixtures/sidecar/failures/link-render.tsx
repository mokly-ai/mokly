import { definePage, defineScreen, MockLink } from "@mokly/mokly";
const hidden = definePage({
  title: "Hidden",
  description: "",
  render: () => "",
});
export const source = defineScreen({
  title: "Source",
  description: "",
  render: () => <MockLink to={hidden}>Link</MockLink>,
});
