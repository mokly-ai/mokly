import { useEffect } from "react";
import { createRoot } from "react-dom/client";

import { CatalogueTree } from "@mokly/ui/catalogue-tree";
import { ChangeStatus } from "@mokly/ui/change-status";
import { CompareModes } from "@mokly/ui/compare-modes";
import { TagChip } from "@mokly/ui/tag-chip";
import { TagPicker } from "@mokly/ui/tag-picker";
import { TopBar } from "@mokly/ui/top-bar";

function Fixture() {
  useEffect(() => {
    document.body.dataset["rendered"] = "";
  }, []);
  return (
    <>
      <TopBar
        searchId="catalogue-search"
        tagPicker={
          <TagPicker
            id="tags"
            focusedIndex={0}
            open
            interactive
            tags={[
              { tag: "forms", selected: false },
              { tag: "onboarding", selected: true },
              { tag: "guides", selected: false },
            ]}
          />
        }
      />
      <nav aria-label="Catalogue">
        <CatalogueTree
          interactive={false}
          sections={[
            {
              id: "screens",
              label: "Screens",
              disclosure: "screens",
              rows: [],
              open: true,
              hidden: false,
            },
          ]}
        />
      </nav>
      <div>
        <TagChip tag="forms" selected={false} />
        <ChangeStatus status="Changed" />
      </div>
      <CompareModes comparable mode="side" together loaded={false} />
    </>
  );
}

createRoot(document.body).render(<Fixture />);
