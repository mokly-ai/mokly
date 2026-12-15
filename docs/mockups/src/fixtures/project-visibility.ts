/**
 * Who can open a project's publications, for each visibility. The setup
 * forms' choice and the Project pane's visibility modal share these lines.
 */
export const visibilityLines = {
  public:
    "Anyone with the link will be able to open this project’s publications.",
  private:
    "Only project members will be able to open this project’s publications.",
} as const;

export type Visibility = keyof typeof visibilityLines;
