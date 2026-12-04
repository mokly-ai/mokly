//! Shared parser context for the plaintext and noscript serialization rules.

use std::collections::BTreeMap;

use crate::foreign_content::{Namespace, breakout};
use crate::noscript_text;
use crate::tree::Element;

#[derive(Clone, Copy)]
enum Integration {
    None,
    Html,
    MathText,
    Annotation(bool),
}

struct Frame {
    token: Token,
    name: String,
    namespace: Namespace,
    integration: Integration,
}

impl Frame {
    fn html_child(&self, name: &str) -> bool {
        self.namespace == Namespace::Html
            || match self.integration {
                Integration::None => false,
                Integration::Html => true,
                Integration::MathText => !matches!(name, "mglyph" | "malignmark"),
                Integration::Annotation(html) => html || name == "svg",
            }
    }

    fn breakout_boundary(&self) -> bool {
        self.namespace == Namespace::Html
            || matches!(self.integration, Integration::Html | Integration::MathText)
    }
}

/// A serialized element can outlive its parser ancestor after foreign-content repair.
#[derive(Clone, Copy, Eq, PartialEq)]
pub(crate) struct Token {
    id: usize,
    index: usize,
    /// Namespace of the serialized start tag.
    pub(crate) namespace: Namespace,
}

impl Token {
    /// Whether this serialized start tag enters the HTML parser namespace.
    pub(crate) fn is_html(self) -> bool {
        self.namespace == Namespace::Html
    }
}

/// Region annotations are transparent; both tree walks enter and leave only elements.
pub(crate) struct TextMode {
    open: Vec<Frame>,
    names: BTreeMap<String, Vec<usize>>,
    html: Vec<usize>,
    noscript: usize,
    templates: usize,
    next: usize,
    plaintext: bool,
    allow_plaintext: bool,
}

impl Default for TextMode {
    fn default() -> Self {
        Self {
            open: Vec::new(),
            names: BTreeMap::new(),
            html: Vec::new(),
            noscript: 0,
            templates: 0,
            next: 0,
            plaintext: false,
            allow_plaintext: true,
        }
    }
}

impl TextMode {
    /// Create parser context that never predicts the obsolete plaintext state.
    pub(crate) fn without_plaintext() -> Self {
        Self {
            allow_plaintext: false,
            ..Self::default()
        }
    }
    /// Whether the parser consumes every later byte as literal text.
    pub(crate) fn plaintext(&self) -> bool {
        self.plaintext
    }

    /// Whether a serialized HTML noscript is open.
    pub(crate) fn inside_noscript(&self) -> bool {
        self.noscript > 0
    }

    /// Whether the parser is in the contents of an HTML template.
    pub(crate) fn in_html_template(&self) -> bool {
        self.templates > 0
    }

    /// Write raw text, guarding the closing text of an open HTML noscript.
    pub(crate) fn write_raw(&self, value: &str, output: &mut String) {
        noscript_text::write_raw(self.inside_noscript(), value, output);
    }

    /// Namespace of a lowercase start tag after any foreign breakout.
    pub(crate) fn namespace_for(&self, name: &str) -> Namespace {
        match self.open.last() {
            Some(parent) if !parent.html_child(name) => parent.namespace,
            _ => match name {
                "svg" => Namespace::Svg,
                "math" => Namespace::Math,
                _ => Namespace::Html,
            },
        }
    }

    /// Advance the effective parser context using the name that the serializer writes.
    pub(crate) fn enter(&mut self, element: &Element, name: &str) -> Token {
        let id = self.next;
        self.next += 1;
        if self.plaintext {
            return Token {
                id,
                index: self.open.len(),
                namespace: Namespace::Html,
            };
        }
        let name = name.to_ascii_lowercase();
        if self
            .open
            .last()
            .is_some_and(|parent| !parent.html_child(&name))
            && breakout(&name, element)
        {
            while self
                .open
                .last()
                .is_some_and(|parent| !parent.breakout_boundary())
            {
                self.pop();
            }
        }
        let namespace = self.namespace_for(&name);
        self.plaintext =
            self.allow_plaintext && namespace == Namespace::Html && name == "plaintext";
        let integration = match (namespace, name.as_str()) {
            (Namespace::Svg, "foreignobject" | "desc" | "title") => Integration::Html,
            (Namespace::Math, "mi" | "mo" | "mn" | "ms" | "mtext") => Integration::MathText,
            (Namespace::Math, "annotation-xml") => {
                Integration::Annotation(element.get("encoding").is_some_and(|encoding| {
                    encoding.eq_ignore_ascii_case("text/html")
                        || encoding.eq_ignore_ascii_case("application/xhtml+xml")
                }))
            }
            _ => Integration::None,
        };
        let token = Token {
            id,
            index: self.open.len(),
            namespace,
        };
        self.names
            .entry(name.clone())
            .or_default()
            .push(token.index);
        if namespace == Namespace::Html {
            self.html.push(token.index);
            match name.as_str() {
                "noscript" => self.noscript += 1,
                "template" => self.templates += 1,
                _ => {}
            }
        }
        self.open.push(Frame {
            token,
            name,
            namespace,
            integration,
        });
        token
    }

    /// Apply an end tag even when foreign-content repair removed its original node.
    pub(crate) fn leave(&mut self, token: Token, name: &str) {
        if self.plaintext {
            return;
        }
        if self.open.last().is_some_and(|frame| frame.token == token) {
            self.pop();
            return;
        }
        if self
            .open
            .last()
            .is_some_and(|frame| frame.namespace != Namespace::Html)
            && let Some(index) = self
                .names
                .get(&name.to_ascii_lowercase())
                .and_then(|indices| indices.last())
                .copied()
            && self.html.last().is_none_or(|html| index > *html)
        {
            self.truncate(index);
        } else if self
            .open
            .get(token.index)
            .is_some_and(|frame| frame.token == token)
        {
            self.truncate(token.index);
        }
    }

    /// Close a generated wrapper only when its own frame is the end tag's target.
    pub(crate) fn close_wrapper(&mut self, token: Token) -> bool {
        if self.plaintext
            || !self.open.get(token.index).is_some_and(|frame| {
                frame.token == token
                    && self
                        .names
                        .get(&frame.name)
                        .and_then(|indices| indices.last())
                        == Some(&token.index)
            })
        {
            return false;
        }
        self.truncate(token.index);
        true
    }

    fn truncate(&mut self, index: usize) {
        while self.open.len() > index {
            self.pop();
        }
    }

    /// Name and HTML-boundary indices avoid rescanning deep surviving ancestors.
    fn pop(&mut self) {
        if let Some(frame) = self.open.pop() {
            if let Some(indices) = self.names.get_mut(&frame.name) {
                indices.pop();
                if indices.is_empty() {
                    self.names.remove(&frame.name);
                }
            }
            if frame.namespace == Namespace::Html {
                self.html.pop();
                match frame.name.as_str() {
                    "noscript" => self.noscript -= 1,
                    "template" => self.templates -= 1,
                    _ => {}
                }
            }
        }
    }
}
