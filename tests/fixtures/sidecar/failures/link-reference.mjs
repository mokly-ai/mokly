import { definePage, defineUseCase } from "@mokly/mokly";
const hidden = definePage({
  title: "Hidden",
  description: "",
  render: () => "",
});
export const source = defineUseCase({
  title: "Source",
  description: "",
  steps: [{ screenPath: hidden }],
});
