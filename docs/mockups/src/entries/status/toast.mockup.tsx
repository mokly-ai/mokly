import { defineComponent } from "@mokly/mokly";

import { toastInput } from "../../components/toast";

const toast = defineComponent(toastInput);

/** The registered wrapper that screens render, so Mokly records each use. */
export const Toast = toast.Component;
export default toast;
