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
    wrapper: Option<&'static str>,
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

    /// Advance the parser context for the element or its generated wrapper.
    pub(crate) fn enter(&mut self, element: &Element, wrapper: Option<&'static str>) -> Token {
        let id = self.next;
        self.next += 1;
        if self.plaintext {
            return Token {
                id,
                index: self.open.len(),
                namespace: Namespace::Html,
            };
        }
        let name = wrapper.unwrap_or(&element.name).to_ascii_lowercase();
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
            wrapper,
        });
        token
    }

    /// Resolve an authored end and report the tags to write in parser order.
    pub(crate) fn leave(
        &mut self,
        token: Token,
        name: &str,
        written: bool,
        mut write_wrapper: impl FnMut(&'static str),
    ) -> bool {
        if self.plaintext {
            return written;
        }
        if self.open.last().is_some_and(|frame| frame.token == token) {
            self.pop();
            return written;
        }
        let name = name.to_ascii_lowercase();
        let target = self.named_end_target(&name, false);
        if let Some(index) = target.filter(|&index| self.open[index].wrapper.is_some()) {
            let Some(authored) = self.named_end_target(&name, true).filter(|_| written) else {
                return false;
            };
            let mut next = Some(index);
            while let Some(index) = next.filter(|&index| index > authored) {
                let Some(wrapper) = self.close_wrapper(self.open[index].token) else {
                    return false;
                };
                write_wrapper(wrapper);
                next = self.named_end_target(&name, false);
            }
            self.truncate(authored);
            return true;
        }
        let original = self
            .open
            .get(token.index)
            .filter(|frame| frame.token == token);
        if let Some(index) = target
            .filter(|&index| self.open[index].namespace != Namespace::Html)
            .or(original.map(|frame| frame.token.index))
        {
            self.truncate(index);
        }
        written
    }

    /// Close a generated wrapper only when its own frame is the end tag's target.
    pub(crate) fn close_wrapper(&mut self, token: Token) -> Option<&'static str> {
        let frame = self.open.get(token.index)?;
        let name = frame.wrapper?;
        let live = frame.token == token && self.named_end_target(name, false) == Some(token.index);
        if self.plaintext || !live {
            return None;
        }
        self.truncate(token.index);
        Some(name)
    }

    /// Resolve a foreign name match or an HTML applet in scope.
    fn named_end_target(&self, name: &str, skip_wrappers: bool) -> Option<usize> {
        let visible = |&index: &usize| !skip_wrappers || self.open[index].wrapper.is_none();
        let html = self.html.iter().rev().find(|&&index| visible(&index));
        let mut names = self.names.get(name)?.iter().rev().copied().filter(visible);
        let nearest = names.next()?;
        if html.is_none_or(|&html| nearest > html) {
            return Some(nearest);
        }
        if name != "applet" {
            return None;
        }
        let index = std::iter::once(nearest)
            .chain(names)
            .find(|&index| self.open[index].namespace == Namespace::Html)?;
        self.open[index + 1..]
            .iter()
            .all(|frame| {
                (skip_wrappers && frame.wrapper.is_some())
                    || !frame.namespace.stops_html_scope(&frame.name)
            })
            .then_some(index)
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
