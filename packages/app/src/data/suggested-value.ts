/**
 * A field whose value an answer suggests and the reader may take over: the
 * slug fields and the repository step's Config path. Three layers decide what
 * the field shows. `automatic` is the latest suggestion. `focused` is the text
 * the field showed when the reader focused it, so a suggestion that arrives
 * while the reader is in the field waits behind it. `manual` is what the
 * reader typed, which no later suggestion replaces.
 */
export interface SuggestedValue {
  automatic: string;
  focused?: string;
  manual?: string;
}

/** An untouched field that shows `automatic`. */
export function createSuggestedValue(automatic = ""): SuggestedValue {
  return { automatic };
}

/** Retain the newest automatic value behind any focused or manual value. */
export function updateAutomaticValue(
  values: SuggestedValue,
  automatic: string,
): SuggestedValue {
  return { ...values, automatic };
}

/** Freeze the text the browser actually displayed when interaction began. */
export function focusSuggestedValue(
  values: SuggestedValue,
  focused: string,
): SuggestedValue {
  return values.manual === undefined ? { ...values, focused } : values;
}

/** Give a manual value permanent ownership, including an empty value. */
export function editSuggestedValue(
  values: SuggestedValue,
  manual: string,
): SuggestedValue {
  return { automatic: values.automatic, manual };
}

/** Reveal the latest automatic value after an untouched interaction ends. */
export function blurSuggestedValue(values: SuggestedValue): SuggestedValue {
  if (values.focused === undefined) return values;
  return values.manual === undefined
    ? { automatic: values.automatic }
    : { automatic: values.automatic, manual: values.manual };
}

/** The value rendered by the controlled input. */
export function shownSuggestedValue(values: SuggestedValue): string {
  return values.manual ?? values.focused ?? values.automatic;
}

/** Whether the reader typed in the field, so no suggestion shows again. */
export function editedSuggestedValue(values: SuggestedValue): boolean {
  return values.manual !== undefined;
}
