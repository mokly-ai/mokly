//! Write nested noscript elements without closing the outer HTML fallback.

use crate::foreign_content::Namespace;
use crate::normalization::ATTRIBUTE;
use crate::serialize::escape;
use crate::text_mode::{TextMode, Token};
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
    /// Write a wrapper whose end tag closes this element.
    Wrapped(&'static str),
}

/// The name and end of a serialized element.
pub(crate) struct Tag<'a> {
    /// Name of the element, including when a wrapper closes it.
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

    /// Write the element's start tag, including any authored attributes.
    pub(crate) fn write_start(&self, element: &Element, output: &mut String, plaintext: bool) {
        output.push('<');
        output.push_str(self.name);
        for attribute in &element.attributes {
            if plaintext && attribute.name == ATTRIBUTE {
                continue;
            }
            output.push_str(&format!(
                " {}=\"{}\"",
                attribute.name,
                escape(&attribute.value)
            ));
        }
        output.push_str(if self.end == End::SelfClosing {
            "/>"
        } else {
            ">"
        });
        if element.is_html()
            && matches!(element.name.as_str(), "pre" | "textarea" | "listing")
            && matches!(element.children.first(), Some(Node::Text(text)) if text.starts_with('\n'))
        {
            output.push('\n');
        }
    }

    /// Keep the nested noscript and choose how to close it without an inner end tag.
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
        Self {
            name,
            end: End::Wrapped(match namespace {
                Namespace::Html => "applet",
                Namespace::Svg => "g",
                Namespace::Math => "mrow",
            }),
        }
    }

    /// Open a wrapper and advance the parser context so its end can close descendants.
    pub(crate) fn open_wrapper(
        &self,
        element: &Element,
        mode: &mut TextMode,
        output: &mut String,
        mark: Option<&'static str>,
    ) -> Option<(Tag<'static>, Token)> {
        let End::Wrapped(name) = self.end else {
            return None;
        };
        output.push('<');
        output.push_str(name);
        if let Some(mark) = mark {
            output.push_str(&format!(" {ATTRIBUTE}=\"{mark}\""));
        }
        output.push('>');
        Some((Tag::paired(name), mode.enter(element, name)))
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
        if matches!(tag.end, End::Omitted | End::Wrapped(_)) {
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
