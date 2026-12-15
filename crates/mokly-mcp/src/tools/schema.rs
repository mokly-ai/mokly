//! The tools and the descriptions that `tools/list` gives.

use serde::Serialize;

/// A tool of the server.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ToolName {
    /// `list_entries`.
    ListEntries,
    /// `render_entry`.
    RenderEntry,
    /// `build_errors`.
    BuildErrors,
}

impl ToolName {
    /// Every tool, in the order of `tools/list`.
    pub const ALL: [Self; 3] = [Self::ListEntries, Self::RenderEntry, Self::BuildErrors];

    /// The tool with this name.
    pub fn parse(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|tool| tool.as_str() == name)
    }

    /// The name of the tool.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::ListEntries => "list_entries",
            Self::RenderEntry => "render_entry",
            Self::BuildErrors => "build_errors",
        }
    }

    /// The description of the tool for `tools/list`.
    pub fn descriptor(self) -> ToolDescriptor {
        let (description, properties, required) = match self {
            Self::ListEntries => (LIST_ENTRIES, Properties::List(LIST_PROPERTIES), &[][..]),
            Self::RenderEntry => (
                RENDER_ENTRY,
                Properties::Render(RENDER_PROPERTIES),
                &["path"][..],
            ),
            Self::BuildErrors => (BUILD_ERRORS, Properties::Empty(EmptyProperties {}), &[][..]),
        };
        ToolDescriptor {
            name: self.as_str(),
            description,
            input_schema: InputSchema {
                kind: "object",
                properties,
                required,
                additional_properties: false,
            },
            annotations: Annotations {
                read_only_hint: true,
            },
        }
    }
}

const LIST_ENTRIES: &str = "List the current entries of the catalogue that serve shows: screens, components, pages, documents and use cases. Each entry has its path, kind, title and source file, and the views that render_entry takes. Give query to keep the entries whose path or title holds it.";

const RENDER_ENTRY: &str = "Make a PNG picture of one entry as serve renders it now, in its frame in the viewer: desktop 1280 × 800, mobile 390 × 844, or the reading frame 760 × 800 of a page or a document without a viewport. A component shows its desktop view in a frame that fits its content. Give the path from list_entries. After you change a screen, a component or a style, render each changed entry and check it.";

const BUILD_ERRORS: &str = "Wait for serve to settle and report its failed rebuild and failed views. Call this after you change a screen, a component or a style. The answer also shows any views that still wait for their first render.";

const LIST_PROPERTIES: ListProperties = ListProperties {
    query: Property::text(
        "Keep the entries whose path or title holds this text, in any letter case.",
    ),
};

const RENDER_PROPERTIES: RenderProperties = RenderProperties {
    path: Property::text("The path of the entry, from list_entries."),
    viewport: Property::choice(
        "The viewport of a screen view, or the frame of a page or a document, which takes the reading frame when not given. It has no effect on a component, which always shows its desktop view.",
        &["mobile", "desktop"],
    ),
    color_scheme: Property::choice(
        "The colour scheme of the view. A document takes its first scheme when not given.",
        &["light", "dark"],
    ),
    full_page: Property {
        kind: "boolean",
        description: "Take the content height, up to 4,000 pixels, in place of the frame height. It has no effect on a component.",
        values: None,
    },
};

/// The description of one tool.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolDescriptor {
    name: &'static str,
    description: &'static str,
    input_schema: InputSchema,
    annotations: Annotations,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct InputSchema {
    #[serde(rename = "type")]
    kind: &'static str,
    properties: Properties,
    #[serde(skip_serializing_if = "<[_]>::is_empty")]
    required: &'static [&'static str],
    additional_properties: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(untagged)]
enum Properties {
    List(ListProperties),
    Render(RenderProperties),
    Empty(EmptyProperties),
}

#[derive(Clone, Debug, Serialize)]
struct EmptyProperties {}

#[derive(Clone, Debug, Serialize)]
struct ListProperties {
    query: Property,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RenderProperties {
    path: Property,
    viewport: Property,
    color_scheme: Property,
    full_page: Property,
}

#[derive(Clone, Debug, Serialize)]
struct Property {
    #[serde(rename = "type")]
    kind: &'static str,
    description: &'static str,
    #[serde(rename = "enum", skip_serializing_if = "Option::is_none")]
    values: Option<&'static [&'static str]>,
}

impl Property {
    const fn text(description: &'static str) -> Self {
        Self {
            kind: "string",
            description,
            values: None,
        }
    }

    const fn choice(description: &'static str, values: &'static [&'static str]) -> Self {
        Self {
            kind: "string",
            description,
            values: Some(values),
        }
    }
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Annotations {
    read_only_hint: bool,
}
