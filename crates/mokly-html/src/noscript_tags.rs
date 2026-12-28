//! Write start tags and preserve leading line feeds in pre, listing, and textarea.
//! Choose safe closing tags for nested noscript elements.

use crate::foreign_content::Namespace;
use crate::normalization::ATTRIBUTE;
use crate::noscript_holders::WRAPPED;
use crate::published_nodes::{first_written, writes_bytes};
use crate::serialize::escape;
use crate::text_mode::{TextMode, Token};
use crate::tree::{Element, Node};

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
    fn paired(name: &'a str) -> Self {
        Self {
            name,
            end: End::Written,
        }
    }

    /// Choose the tags for an element in the effective parser context.
    /// A `private` pass also writes a repair marker for each region without published bytes.
    pub(crate) fn for_element(
        element: &'a Element,
        mode: &TextMode,
        following: Closers,
        private: bool,
    ) -> Self {
        if mode.inside_noscript()
            && !mode.plaintext()
            && element.name.eq_ignore_ascii_case("noscript")
        {
            let wrapped = private
                && element
                    .get(ATTRIBUTE)
                    .is_some_and(|id| id.ends_with(WRAPPED));
            let following = if wrapped {
                Closers::default()
            } else {
                following
            };
            Self::nested(element, mode.namespace_for("noscript"), following, private)
        } else {
            Self::paired(&element.name)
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
        if element.is_html() && matches!(element.name.as_str(), "pre" | "textarea" | "listing") {
            let first = if plaintext {
                element.children.first()
            } else {
                first_written(&element.children)
            };
            if matches!(first, Some(Node::Text(text)) if text.starts_with('\n')) {
                output.push('\n');
            }
        }
    }

    /// Keep the nested noscript and choose how to close it without an inner end tag.
    fn nested(
        element: &'a Element,
        namespace: Namespace,
        following: Closers,
        private: bool,
    ) -> Self {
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
                end: if private && !element.children.is_empty() {
                    End::Written
                } else {
                    End::SelfClosing
                },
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

    /// Open a wrapper in the parser context and add its end to the enclosing ends.
    pub(crate) fn open_wrapper(
        &self,
        element: &Element,
        mode: &mut TextMode,
        following: &mut Closers,
    ) -> Option<Wrapper> {
        let End::Wrapped(name) = self.end else {
            return None;
        };
        let token = mode.enter(element, Some(name));
        *following = following.before(&Tag::paired(name), token.namespace, mode.in_html_template());
        Some(Wrapper { name, token })
    }

    /// Whether the start tag completes this serialized element.
    pub(crate) fn closes_at_start(&self, element: &Element) -> bool {
        self.end == End::SelfClosing || (element.is_html() && void(&element.name))
    }
}

/// The generated parent of a nested noscript element.
pub(crate) struct Wrapper {
    name: &'static str,
    /// Identity of the wrapper in the parser context.
    pub(crate) token: Token,
}

impl Wrapper {
    /// What the end tag of the wrapper closes.
    pub(crate) fn closers(&self, mode: &TextMode) -> Closers {
        Closers::default().before(
            &Tag::paired(self.name),
            self.token.namespace,
            mode.in_html_template(),
        )
    }

    /// Write the wrapper start tag and, during normalization, its private mark.
    pub(crate) fn write_start(&self, output: &mut String, mark: Option<&'static str>) {
        output.push('<');
        output.push_str(self.name);
        if let Some(mark) = mark {
            output.push_str(&format!(" {ATTRIBUTE}=\"{mark}\""));
        }
        output.push('>');
    }
}

/// Write a closing tag outside of plaintext mode.
pub(crate) fn write_end(name: &str, output: &mut String) {
    output.push_str("</");
    output.push_str(name);
    output.push('>');
}

fn void(name: &str) -> bool {
    matches!(
        name,
        "area"
            | "base"
            | "br"
            | "col"
            | "embed"
            | "hr"
            | "img"
            | "input"
            | "link"
            | "meta"
            | "param"
            | "source"
            | "track"
            | "wbr"
    )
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
    pub(crate) fn closes(self, namespace: Namespace) -> bool {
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
