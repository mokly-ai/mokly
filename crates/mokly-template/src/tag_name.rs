//! The literal-name rule for component calls.

use mokly_model::fixed;
use mokly_model::fixed::Fixed;

/// An HTML tag name and whether the template wrote any part of it.
#[derive(Clone, Copy)]
pub struct TagName<'a> {
    name: &'a str,
    literal: bool,
    custom: bool,
}

impl<'a> TagName<'a> {
    /// Diagnostic for a template-written name in the custom element namespace.
    pub const COMPUTED_ELEMENT: Fixed = fixed!("a hyphenated element name must be literal");

    /// Classify a name using the source of the tag bytes.
    pub fn new(name: &'a str, literal: bool) -> Self {
        Self {
            name,
            literal,
            custom: name.contains('-') && !name.starts_with("mokly-"),
        }
    }

    pub(crate) fn in_markup(name: &'a str, literal: bool, prefix: &str) -> Self {
        let mut tag = Self::new(name, literal);
        tag.custom &= literal || !"mokly-".starts_with(prefix);
        tag
    }

    /// Whether the authored name is complete and literal.
    pub fn is_literal(self) -> bool {
        self.literal
    }

    /// Look up a component only for a literal name.
    pub fn component<T>(self, lookup: impl FnOnce(&str) -> Option<T>) -> Option<T> {
        self.literal.then(|| lookup(self.name)).flatten()
    }

    /// Whether the known name bytes establish a hyphenated name outside the reserved prefix.
    pub fn is_custom_element(self) -> bool {
        self.custom
    }
}
