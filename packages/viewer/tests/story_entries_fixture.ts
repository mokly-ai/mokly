/** Published catalogues of a stories entry: the Menu and its stories. */

import type {
  CatalogueChanges,
  CatalogueComponent,
  CatalogueStory,
  ChangesStatus,
} from "@mokly/model";

import type { ShellCatalogueReadModel } from "../src/catalogue/scoped_types.js";

import {
  publishedComponent,
  publishedModel,
  removedEntry,
} from "./published_entries_fixture.js";

/** The published Storybook's address of a story, by its Storybook id. */
export function storyUrl(id: string): string {
  return `https://storybook.example.com/storybook/?path=/story/${id}`;
}

/** One component record of a stories file, with its story and its Changes. */
export function storyComponent(
  path: string,
  title: string,
  story: CatalogueStory,
  changes: CatalogueChanges,
  variantOf?: string,
): CatalogueComponent {
  return {
    ...publishedComponent(path, title),
    changes,
    story,
    ...(variantOf === undefined ? {} : { variantOf }),
  };
}

/** A story with the story URL of its Storybook id. */
function linked(name: string, id: string): CatalogueStory {
  return { name, url: storyUrl(id) };
}

/**
 * The index of the Menu's stories file under one Changes status. Its first
 * story, Collapsed, renders the Menu's own page, the branch changed Expanded
 * and added Disabled, and each of them has a story URL. Plain's story has no
 * Storybook id, so it has no URL. While Changes is ready, Old is a removed
 * record that still carries its story, which no build writes, so its page
 * shows that the shell itself leaves out both rows. Under any other status,
 * every entry carries that status, and there is no removed record.
 */
export function menuModel(
  status: ChangesStatus = "ready",
): ShellCatalogueReadModel {
  const changes = (
    kind: "added" | "changed" | "unmodified",
  ): CatalogueChanges =>
    status === "ready"
      ? { included: kind !== "unmodified", kind, status }
      : { status };
  const old = storyComponent("old", "Old", linked("Old", "example-old--old"), {
    included: true,
    kind: "removed",
    status: "ready",
  });
  const model = {
    ...publishedModel({
      components: [
        storyComponent(
          "menu",
          "Menu",
          linked("Collapsed", "example-menu--collapsed"),
          changes("unmodified"),
        ),
        storyComponent(
          "menu/expanded",
          "Expanded",
          linked("Expanded", "example-menu--expanded"),
          changes("changed"),
          "menu",
        ),
        storyComponent(
          "menu/disabled",
          "Disabled",
          linked("Disabled", "example-menu--disabled"),
          changes("added"),
          "menu",
        ),
        storyComponent(
          "plain",
          "Plain",
          { name: "First Item" },
          changes("unmodified"),
        ),
      ],
      removedEntries: status === "ready" ? [removedEntry(old, [])] : [],
      tree: [
        {
          kind: "entry",
          path: "menu",
          children: [
            { kind: "entry", path: "menu/expanded" },
            { kind: "entry", path: "menu/disabled" },
          ],
        },
        { kind: "entry", path: "plain" },
      ],
    }),
    changesStatus: status,
  };
  // The merge base is present exactly while Changes is ready.
  if (status !== "ready") delete model.baseCommit;
  return model;
}
