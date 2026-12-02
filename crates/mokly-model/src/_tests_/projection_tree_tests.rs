//! Tree order preserves authored variants, folder metadata, and English titles.

use crate::catalogue::{
    CatalogueModel, EntryContent, EntryMetadata, FolderRecord, ModelEntry, SourceLocation,
    VisualEntry,
};
use crate::public_index::CatalogueNode;

use super::{build, path};

fn source() -> SourceLocation {
    SourceLocation {
        path: "specs/index.page.html".into(),
        line: 1,
        column: 1,
        export: None,
    }
}
fn entry(path: &str, title: &str) -> ModelEntry {
    ModelEntry {
        metadata: EntryMetadata {
            path: path.into(),
            title: title.into(),
            description: String::new(),
            tags: vec![],
            rationale: None,
            related_docs: vec![],
            moved_from: None,
            moved_from_source: None,
            variant_of: None,
            is_index: false,
            source: source(),
            root_index: 0,
        },
        content: EntryContent::Page,
    }
}
fn model(entries: Vec<ModelEntry>) -> CatalogueModel {
    CatalogueModel {
        entries,
        folders: vec![],
        sources: vec![],
        color_schemes: vec![],
    }
}
fn folder(path: &str, order: Vec<&str>) -> FolderRecord {
    FolderRecord {
        path: path.into(),
        title: None,
        order: Some(order.into_iter().map(String::from).collect()),
        hidden: None,
        source: source(),
    }
}

fn index_screen(path: &str, title: &str) -> ModelEntry {
    let mut screen = entry(path, title);
    screen.metadata.is_index = true;
    screen.content = EntryContent::Screen {
        visual: VisualEntry {
            control_order: Vec::new(),
            color_schemes: vec![],
            prop_schema: Default::default(),
            props: Default::default(),
            controls: Default::default(),
        },
        address: None,
        use_case_paths: vec![],
    };
    screen
}

#[test]
fn folder_rows_precede_english_title_order_and_authored_order_keeps_the_rest() {
    let mut catalogue = model(vec![
        entry("o", "Omega"),
        entry("e", "Éclair"),
        entry("a", "Alpha"),
        entry("folder/z", "Zebra"),
    ]);
    let tree = build(&catalogue);
    assert_eq!(
        tree.iter().map(path).collect::<Vec<_>>(),
        ["folder", "a", "e", "o"]
    );
    catalogue.entries.reverse();
    assert_eq!(
        serde_json::to_string(&build(&catalogue)).unwrap(),
        serde_json::to_string(&tree).unwrap()
    );
    catalogue.folders.push(folder("", vec!["o", "...", "a"]));
    assert_eq!(
        build(&catalogue).iter().map(path).collect::<Vec<_>>(),
        ["o", "folder", "e", "a"]
    );
}

#[test]
fn an_index_screen_is_the_first_child_of_its_folder_and_owns_only_its_variants() {
    let panel = index_screen("panel", "Panel");
    let mut first = entry("panel/z", "First authored");
    first.metadata.variant_of = Some("panel".into());
    let mut second = entry("panel/a", "Second authored");
    second.metadata.variant_of = Some("panel".into());
    let mut catalogue = model(vec![panel, first, second, entry("panel/guide", "Guide")]);
    let mut record = folder("panel", vec!["guide"]);
    record.hidden = Some(true);
    catalogue.folders.push(record);
    let tree = build(&catalogue);
    let CatalogueNode::Folder {
        title,
        index,
        hidden,
        order,
        children,
        ..
    } = &tree[0]
    else {
        panic!("a folder with an index screen must stay a folder node")
    };
    assert_eq!(title, "Panel");
    assert_eq!(index.as_deref(), Some("panel"));
    assert!(hidden.is_some());
    assert_eq!(order.as_deref(), Some(["guide".to_string()].as_slice()));
    assert_eq!(
        children.iter().map(path).collect::<Vec<_>>(),
        ["panel", "panel/guide"]
    );
    let CatalogueNode::Entry {
        children: Some(variants),
        ..
    } = &children[0]
    else {
        panic!("the index screen must own its variants")
    };
    assert_eq!(
        variants.iter().map(path).collect::<Vec<_>>(),
        ["panel/z", "panel/a"]
    );
}

#[test]
fn a_folder_record_titles_the_folder_of_an_index_screen() {
    let mut catalogue = model(vec![index_screen("area", "Home")]);
    let mut record = folder("area", vec![]);
    record.title = Some("Area".into());
    catalogue.folders.push(record);
    let CatalogueNode::Folder {
        title, children, ..
    } = &build(&catalogue)[0]
    else {
        panic!("a folder with its own page must stay a folder node")
    };
    assert_eq!(title, "Area");
    assert_eq!(children.iter().map(path).collect::<Vec<_>>(), ["area"]);
}

#[test]
fn a_lone_index_screen_without_a_folder_record_stands_alone_with_its_variants() {
    let mut variant = entry("area/empty", "Empty");
    variant.metadata.variant_of = Some("area".into());
    let mut page = entry("guide", "Guide");
    page.metadata.is_index = true;
    let catalogue = model(vec![index_screen("area", "Home"), variant, page]);
    let tree = build(&catalogue);
    let [
        CatalogueNode::Folder {
            children: guide, ..
        },
        CatalogueNode::Entry {
            path: area,
            children: Some(variants),
        },
    ] = tree.as_slice()
    else {
        panic!("a lone index screen stands alone and a lone index page keeps its folder")
    };
    assert_eq!(area, "area");
    assert_eq!(
        variants.iter().map(path).collect::<Vec<_>>(),
        ["area/empty"]
    );
    assert_eq!(guide.iter().map(path).collect::<Vec<_>>(), ["guide"]);
}
