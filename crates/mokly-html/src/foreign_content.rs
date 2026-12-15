//! Namespaces and foreign-content rules used when writing HTML.

use crate::tree::Element;

/// The namespace the HTML parser uses for a serialized start tag.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Namespace {
    /// HTML.
    Html,
    /// Scalable Vector Graphics.
    Svg,
    /// MathML.
    Math,
}

impl Namespace {
    /// Elements that stop an HTML end tag's ordinary scope search.
    pub(crate) fn stops_html_scope(self, name: &str) -> bool {
        match self {
            Self::Html => matches!(
                name,
                "applet"
                    | "caption"
                    | "html"
                    | "marquee"
                    | "object"
                    | "select"
                    | "table"
                    | "td"
                    | "template"
                    | "th"
            ),
            Self::Svg => matches!(name, "foreignObject" | "foreignobject" | "desc" | "title"),
            Self::Math => matches!(name, "mi" | "mo" | "mn" | "ms" | "mtext" | "annotation-xml"),
        }
    }
}

/// Whether the start tag can pop open foreign elements.
pub(crate) fn breakout(name: &str, element: &Element) -> bool {
    matches!(
        name,
        "b" | "big"
            | "blockquote"
            | "body"
            | "br"
            | "center"
            | "code"
            | "dd"
            | "div"
            | "dl"
            | "dt"
            | "em"
            | "embed"
            | "h1"
            | "h2"
            | "h3"
            | "h4"
            | "h5"
            | "h6"
            | "head"
            | "hr"
            | "i"
            | "img"
            | "li"
            | "listing"
            | "menu"
            | "meta"
            | "nobr"
            | "ol"
            | "p"
            | "pre"
            | "ruby"
            | "s"
            | "small"
            | "span"
            | "strong"
            | "strike"
            | "sub"
            | "sup"
            | "table"
            | "tt"
            | "u"
            | "ul"
            | "var"
    ) || (name == "font"
        && ["color", "face", "size"]
            .iter()
            .any(|name| element.get(name).is_some()))
}
