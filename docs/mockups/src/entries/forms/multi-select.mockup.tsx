import { defineComponent } from "@mokly/mokly";

import { multiSelectInput } from "../../components/multi-select";

const multiSelect = defineComponent(multiSelectInput);

/** The registered wrapper that screens render, so Mokly records each use. */
export const MultiSelect = multiSelect.Component;
export default multiSelect;
