//! The final render preserves document safety and numbers the normalized body.

use std::collections::BTreeMap;

use mokly_catalogue::discovery::Inventory;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_html::composition::Composed;
use mokly_html::diagnostic_code::Code;
use mokly_html::error::HtmlError;
use mokly_html::tree::{Node, element};
use mokly_html::{markdown, tree};
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::{CatalogueModel, ModelEntry};
use mokly_model::usage::CatalogueUsage;
use serde_json::json;
use unimock::Unimock;

use crate::error::GraphError;
use crate::key::NodeKey;
use crate::rendering;
use crate::types::DocumentPlan;

#[test]
fn injected_unsafe_markdown_output_keeps_its_file_and_exact_reason() {
    let entry: ModelEntry = serde_json::from_value(json!({
        "metadata": {"path":"notes","title":"Notes","description":"","tags":[],
            "relatedDocs":[],"isIndex":false,"rootIndex":0,
            "source":{"path":"specs/notes.md","line":1,"column":1}},
        "content":{"kind":"document","colorSchemes":["light"],"resources":[]}
    }))
    .unwrap();
    let catalogue = catalogue(&entry);
    let mut nodes = markdown::render(
        "Text",
        "Notes",
        ColorScheme::Light,
        "notes/index.html",
        &Unimock::new(()),
    )
    .unwrap();
    let tree::Node::Element(html) = &mut nodes[1] else {
        panic!()
    };
    let tree::Node::Element(body) = &mut html.children[1] else {
        panic!()
    };
    let tree::Node::Element(main) = &mut body.children[0] else {
        panic!()
    };
    main.children.push(tree::element("iframe", &[], Vec::new()));
    let document = Composed {
        tree: nodes,
        usage: CatalogueUsage::Ready {
            instances: Vec::new(),
            slots: Vec::new(),
            ranges: Vec::new(),
        },
        warnings: Vec::new(),
        resources: Vec::new(),
        components: Vec::new(),
        links: Vec::new(),
    };
    let plan = DocumentPlan {
        resource_key: "test".into(),
        route: "notes/index.html".into(),
        key: NodeKey("key".into()),
        entry: 0,
        viewport: None,
        color_scheme: ColorScheme::Light,
        stylesheets: Vec::new(),
    };
    let GraphError::Attempt { failures, .. } =
        rendering::finish(document, &plan, &entry, &catalogue).unwrap_err()
    else {
        panic!()
    };
    let GraphError::Html {
        source: HtmlError::Located { location, source },
    } = &failures[0]
    else {
        panic!()
    };
    assert_eq!(location.path, "specs/notes.md");
    assert_eq!((location.line, location.column), (1, 1));
    let HtmlError::Invalid { code, message, .. } = source.as_ref() else {
        panic!()
    };
    assert_eq!(*code, Code::BuildInvalid);
    assert_eq!(
        message,
        "unsafe rendered document: element <iframe> is not allowed"
    );
}

#[test]
fn map_numbers_the_foster_parented_body_and_serializes_canonical_json() {
    let entry: ModelEntry = serde_json::from_value(json!({
        "metadata": {"path":"home","title":"Home","description":"","tags":[],
            "relatedDocs":[],"isIndex":false,"rootIndex":0,
            "source":{"path":"specs/home.screen.html","line":1,"column":1}},
        "content":{"kind":"screen","useCasePaths":[], "visual":{
            "props":{}, "propSchema":{"type":"object","properties":{},"additionalProperties":false},
            "colorSchemes":["light"], "controls":{}, "controlOrder":[]
        }}
    }))
    .unwrap();
    let table = element(
        "table",
        &[],
        vec![
            element("div", &[("id", "foster")], vec![Node::Text("x".into())]),
            element(
                "tr",
                &[],
                vec![element("td", &[], vec![Node::Text("in".into())])],
            ),
        ],
    );
    let document = Composed {
        tree: vec![element(
            "html",
            &[],
            vec![element("body", &[], vec![table])],
        )],
        usage: CatalogueUsage::Ready {
            instances: vec![],
            slots: vec![],
            ranges: vec![],
        },
        warnings: vec![],
        resources: vec![],
        components: vec![],
        links: vec![],
    };
    let plan = DocumentPlan {
        resource_key: "test".into(),
        route: "home/index.mobile.html".into(),
        key: NodeKey("key".into()),
        entry: 0,
        viewport: Some(Viewport::Mobile),
        color_scheme: ColorScheme::Light,
        stylesheets: Vec::new(),
    };
    let artifact = rendering::finish(document, &plan, &entry, &catalogue(&entry)).unwrap();
    let expected = concat!(
        r#"{"count":5,"regions":[],"rows":[[0,0,null,null,1,null,null,4245442695],"#,
        r#"[2,0,null,null,null,null,null,2166136261],[3,0,1,null,null,null,null,2166136261],"#,
        r#"[4,0,2,null,null,null,null,2166136261],[5,0,3,null,null,null,null,1094220446]],"#,
        r#""schemaVersion":1,"strings":["div","foster","table","tbody","tr","td"],"tagChecksum":271933062}"#,
        "\n",
    );
    assert_eq!(artifact.elements.as_deref(), Some(expected.as_bytes()));
}

#[test]
fn the_map_encoder_omits_a_map_one_byte_above_the_file_budget() {
    let document = Composed {
        tree: vec![element("html", &[], vec![element("body", &[], vec![])])],
        usage: CatalogueUsage::Ready {
            instances: vec![],
            slots: vec![],
            ranges: vec![],
        },
        warnings: vec![],
        resources: vec![],
        components: vec![],
        links: vec![],
    };
    let expected = b"{\"count\":0,\"regions\":[],\"rows\":[],\"schemaVersion\":1,\"strings\":[],\"tagChecksum\":2166136261}\n";
    assert_eq!(
        rendering::encode_elements(&document, 1, expected.len()).as_deref(),
        Some(expected.as_slice())
    );
    assert_eq!(
        rendering::encode_elements(&document, 1, expected.len() - 1),
        None
    );
}

fn catalogue(entry: &ModelEntry) -> PreparedCatalogue {
    PreparedCatalogue {
        javascript: Default::default(),
        dependency_directories: Default::default(),
        model: CatalogueModel {
            entries: vec![entry.clone()],
            folders: Vec::new(),
            sources: Vec::new(),
            color_schemes: vec![ColorScheme::Light],
        },
        inventory: Inventory::default(),
        templates: BTreeMap::new(),
        documents: BTreeMap::new(),
        slot_fragments: BTreeMap::new(),
        elements: BTreeMap::new(),
        prop_validators: Default::default(),
        warnings: Vec::new(),
    }
}
