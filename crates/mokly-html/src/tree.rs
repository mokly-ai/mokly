//! Owned, thread-safe HTML5 trees with explicit composition regions.

use std::mem;

use mokly_model::catalogue::SourceLocation;
use mokly_model::usage::ComponentInputOwner;

use crate::attribute_handles::AttributeHandle;
use crate::fragment::StyleAttribution;
use crate::links::Reference;

/// One parsed attribute, in authored order.
#[derive(Clone, Debug, PartialEq)]
pub struct Attribute {
    /// Qualified attribute name, including a namespace prefix when present.
    pub name: String,
    /// Decoded attribute value.
    pub value: String,
}

/// Verified template attribute handles, separate from an element's decoded text.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct AttributeHandles(pub(crate) Vec<AttributeHandle>);

/// An element after the HTML5 tree builder has placed it.
#[derive(Clone, Debug)]
pub struct Element {
    /// Trusted sidecar style owners; authored attributes cannot create this annotation.
    pub style_owners: Option<Vec<String>>,
    /// Per-rule comparison ownership without changes to serialized bytes.
    pub style_attribution: Option<Vec<StyleAttribution>>,
    /// Private invocation-site token for repeated placements; excluded from identity keys.
    pub origin: Option<String>,
    /// Package-written logical destination, absent on consumer-authored metadata.
    pub navigation: Option<Reference>,
    /// Authored start tag coordinate, absent on implied or package-owned elements.
    pub source: Option<SourceLocation>,
    /// Link-control invocation override used before normalization.
    /// A present, empty override marks an invocation without an authored source.
    pub link_control_source: Option<Box<Option<SourceLocation>>>,
    /// Local tag name; HTML names are lowercase.
    pub name: String,
    /// Namespace URI, preserved for SVG and MathML.
    pub namespace: String,
    /// Ordered, decoded attributes.
    pub attributes: Vec<Attribute>,
    /// The template parser's private value references for these attributes.
    pub attribute_handles: AttributeHandles,
    /// Parsed or composed children.
    pub children: Vec<Node>,
}

impl Element {
    /// Location for link diagnostics during composition.
    pub(crate) fn link_source(&self) -> Option<&SourceLocation> {
        self.link_control_source
            .as_deref()
            .unwrap_or(&self.source)
            .as_ref()
    }

    /// Read one attribute without changing its position.
    pub fn get(&self, name: &str) -> Option<&str> {
        self.attributes
            .iter()
            .find(|a| a.name == name)
            .map(|a| a.value.as_str())
    }

    /// Set an attribute, keeping its original position when present.
    pub fn set(&mut self, name: &str, value: impl Into<String>) {
        self.attribute_handles.remove(name);
        if let Some(attribute) = self.attributes.iter_mut().find(|a| a.name == name) {
            attribute.value = value.into();
        } else {
            self.attributes.push(Attribute {
                name: name.into(),
                value: value.into(),
            });
        }
    }

    /// Remove and return an attribute value.
    pub fn take(&mut self, name: &str) -> Option<String> {
        let index = self.attributes.iter().position(|a| a.name == name)?;
        self.attribute_handles.remove(name);
        Some(self.attributes.remove(index).value)
    }

    /// True only in the HTML namespace.
    pub fn is_html(&self) -> bool {
        self.namespace == "http://www.w3.org/1999/xhtml"
    }
}

/// An annotation around a sequence of siblings with one physical parent.
#[derive(Clone, Debug)]
pub struct Region {
    /// Document-order inspection id, allocated after composition.
    pub id: String,
    /// Annotation payload. No comment offsets are stored.
    pub kind: RegionKind,
}

/// Ownership and material-ignore information attached by composition.
#[derive(Clone, Debug)]
pub enum RegionKind {
    /// A component on its own page; serialized without markers.
    Root {
        /// Component parent path.
        path: String,
    },
    /// One logical instance; repeated placements can share its key.
    Instance {
        /// Registered component parent path.
        path: String,
        /// Logical input identity.
        key: String,
        /// Validated local input id.
        local_id: String,
        /// Canonical data-props digest.
        props_key: String,
    },
    /// A supplied slot keeps its original input owner.
    Slot {
        /// Logical slot key.
        key: String,
        /// Receiving instance key.
        instance_key: String,
        /// Declared name.
        name: String,
        /// Supplier's input owner.
        owner: ComponentInputOwner,
    },
    /// An active ignore region; scopes have already resolved.
    Ignore {
        /// Authored pairing id.
        id: String,
        /// Optional material key.
        material_key: Option<String>,
    },
}

/// Parsed node. Region nodes contain annotations, never source markers.
pub enum Node {
    /// HTML5 element.
    Element(Element),
    /// Decoded text, including raw-text content.
    Text(String),
    /// Ordinary comment.
    Comment(String),
    /// Document doctype.
    Doctype(String),
    /// Annotated sibling range.
    Region {
        /// Ownership or ignore annotation.
        region: Region,
        /// Annotated children.
        children: Vec<Node>,
    },
}

impl Node {
    /// Immediate children; leaf nodes return an empty slice.
    pub fn children(&self) -> &[Node] {
        match self {
            Self::Element(element) => &element.children,
            Self::Region { children, .. } => children,
            _ => &[],
        }
    }

    /// Mutable child storage, present only for elements and regions.
    pub fn children_mut(&mut self) -> Option<&mut Vec<Node>> {
        match self {
            Self::Element(element) => Some(&mut element.children),
            Self::Region { children, .. } => Some(children),
            _ => None,
        }
    }

    /// Detach children before processing or releasing a node.
    pub fn take_children(&mut self) -> Vec<Node> {
        self.children_mut().map_or_else(Vec::new, mem::take)
    }

    pub(crate) fn take_element(&mut self) -> Option<Element> {
        let Self::Element(element) = self else {
            return None;
        };
        Some(Element {
            style_owners: element.style_owners.take(),
            style_attribution: element.style_attribution.take(),
            origin: element.origin.take(),
            navigation: element.navigation.take(),
            source: element.source.take(),
            link_control_source: element.link_control_source.take(),
            name: mem::take(&mut element.name),
            namespace: mem::take(&mut element.namespace),
            attributes: mem::take(&mut element.attributes),
            attribute_handles: mem::take(&mut element.attribute_handles),
            children: mem::take(&mut element.children),
        })
    }
}

/// Document-order traversal over elements, regions, and leaf nodes.
pub struct Walk<'a> {
    pending: Vec<&'a Node>,
}

/// Walk every descendant with an explicit stack, including region children.
pub fn walk(nodes: &[Node]) -> Walk<'_> {
    Walk {
        pending: nodes.iter().rev().collect(),
    }
}

impl<'a> Iterator for Walk<'a> {
    type Item = &'a Node;

    fn next(&mut self) -> Option<Self::Item> {
        let node = self.pending.pop()?;
        self.pending.extend(node.children().iter().rev());
        Some(node)
    }
}

/// Construct a package-owned HTML element.
pub fn element(name: &str, attributes: &[(&str, &str)], children: Vec<Node>) -> Node {
    Node::Element(Element {
        style_owners: None,
        style_attribution: None,
        origin: None,
        navigation: None,
        source: None,
        link_control_source: None,
        name: name.into(),
        namespace: "http://www.w3.org/1999/xhtml".into(),
        attributes: attributes
            .iter()
            .map(|(name, value)| Attribute {
                name: (*name).into(),
                value: (*value).into(),
            })
            .collect(),
        attribute_handles: AttributeHandles::default(),
        children,
    })
}
