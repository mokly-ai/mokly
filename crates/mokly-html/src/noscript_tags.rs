//! Write nested noscript elements without closing the outer HTML fallback.

use crate::foreign_content::Namespace;
use crate::tree::{Element, Node, RegionKind, walk};

/// How the serialized tag closes.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum End {
    /// Write a matching end tag.
    Written,
    /// Let a later enclosing end tag close this element.
    Omitted,
    /// Close a foreign element in its start tag.
    SelfClosing,
}

/// The name and end of a serialized element.
pub(crate) struct Tag<'a> {
    /// Name to write in the start and end tags.
    pub(crate) name: &'a str,
    /// How the parser closes this element.
    pub(crate) end: End,
}

impl<'a> Tag<'a> {
    /// Write the ordinary start and end tags for a name.
    pub(crate) fn paired(name: &'a str) -> Self {
        Self {
            name,
            end: End::Written,
        }
    }

    /// Keep the element when it can close without writing an inner noscript end tag.
    /// HTML `applet` preserves the list-item boundary. The SVG replacement
    /// `mokly-noscript` is an unknown SVG element. It draws and styles its
    /// children as the authored SVG `noscript` does and makes the same resource
    /// requests. Only selectors and scripts that name `noscript` miss the
    /// replacement. MathML `mrow` lays out its children as an unknown MathML
    /// element does.
    pub(crate) fn nested(element: &'a Element, namespace: Namespace, following: Closers) -> Self {
        let name = element.name.as_str();
        if following.closes(namespace) {
            return Self {
                name,
                end: End::Omitted,
            };
        }
        if namespace != Namespace::Html && !element.children.iter().any(writes_bytes) {
            return Self {
                name,
                end: End::SelfClosing,
            };
        }
        Self::paired(match namespace {
            Namespace::Html => "applet",
            Namespace::Svg => "mokly-noscript",
            Namespace::Math => "mrow",
        })
    }
}

/// Whether a node contributes content or a marker between two end tags.
pub(crate) fn writes_bytes(node: &Node) -> bool {
    writes_at_node(node)
        || matches!(node, Node::Region { children, .. } if walk(children).any(writes_at_node))
}

fn writes_at_node(node: &Node) -> bool {
    match node {
        Node::Text(text) => !text.is_empty(),
        Node::Region { region, .. } => {
            matches!(
                region.kind,
                RegionKind::Instance { .. } | RegionKind::Slot { .. }
            )
        }
        _ => true,
    }
}

#[derive(Clone, Copy, Default, PartialEq, Eq)]
enum HtmlEnd {
    #[default]
    None,
    InScope,
    TableOrTemplate,
}

/// Which nested noscript elements can close before the next node or marker.
#[derive(Clone, Copy, Default)]
pub(crate) struct Closers {
    html: HtmlEnd,
    foreign: bool,
}

impl Closers {
    fn closes(self, namespace: Namespace) -> bool {
        match namespace {
            Namespace::Html => self.html != HtmlEnd::None,
            Namespace::Svg | Namespace::Math => self.foreign,
        }
    }

    /// Extend the sequence of enclosing end tags by one tag.
    pub(crate) fn before(self, tag: &Tag<'_>, namespace: Namespace, in_template: bool) -> Self {
        if tag.end == End::Omitted {
            return self;
        }
        let name = tag.name;
        let rule = html_end_rule(name);
        if namespace != Namespace::Html {
            // A foreign end tag with generic HTML behaviour stops at an open HTML noscript.
            let html = match self.html {
                HtmlEnd::InScope if namespace.stops_html_scope(name) => HtmlEnd::None,
                inherited if rule == HtmlEndRule::Generic => inherited,
                _ => HtmlEnd::None,
            };
            return Self {
                html,
                foreign: true,
            };
        }
        let html = match rule {
            HtmlEndRule::Pop => HtmlEnd::InScope,
            HtmlEndRule::TableOrTemplate => HtmlEnd::TableOrTemplate,
            HtmlEndRule::Form if in_template => HtmlEnd::InScope,
            HtmlEndRule::Form | HtmlEndRule::Generic => self.html,
            HtmlEndRule::Other => HtmlEnd::None,
        };
        Self {
            html,
            foreign: false,
        }
    }
}

#[derive(PartialEq, Eq)]
enum HtmlEndRule {
    Pop,
    TableOrTemplate,
    Form,
    Generic,
    Other,
}

/// The HTML tree builder stops generic ends at noscript because it is special.
/// Formatting ends can reparent it. The outer noscript end must close the outer element.
fn html_end_rule(name: &str) -> HtmlEndRule {
    match name {
        "address" | "applet" | "article" | "aside" | "blockquote" | "button" | "center" | "dd"
        | "details" | "dialog" | "dir" | "div" | "dl" | "dt" | "fieldset" | "figcaption"
        | "figure" | "footer" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "header" | "hgroup"
        | "li" | "listing" | "main" | "marquee" | "menu" | "nav" | "object" | "ol" | "p"
        | "pre" | "search" | "section" | "select" | "summary" | "ul" => HtmlEndRule::Pop,
        "caption" | "table" | "tbody" | "td" | "template" | "tfoot" | "th" | "thead" | "tr" => {
            HtmlEndRule::TableOrTemplate
        }
        "form" => HtmlEndRule::Form,
        "a" | "b" | "big" | "body" | "br" | "code" | "colgroup" | "em" | "font" | "head"
        | "html" | "i" | "nobr" | "noscript" | "s" | "small" | "strike" | "strong" | "tt" | "u" => {
            HtmlEndRule::Other
        }
        _ => HtmlEndRule::Generic,
    }
}
