//! Which enclosing element closes each nested noscript that has no end tag of its own.

use crate::foreign_content::Namespace;
use crate::noscript_tags::Closers;

/// Ends the private identity of a nested noscript that gets a wrapper although an end tag follows.
pub(crate) const WRAPPED: &str = "-wrapped";

/// The number of an annotated element, with or without the mark of its wrapper.
pub(crate) fn number(id: &str) -> Option<usize> {
    id.strip_suffix(WRAPPED).unwrap_or(id).parse().ok()
}

/// A nested noscript without an end tag of its own.
pub(crate) struct Unclosed {
    /// Position of its first holder in the list.
    pub(crate) holder: usize,
    /// Whether it is an HTML element. A wrapper keeps the content of only such an element inside.
    pub(crate) html: bool,
}

/// An enclosing element whose end tag can close a nested noscript.
pub(crate) struct Holder {
    /// Number of the element in the annotation.
    number: usize,
    /// Whether the parser adds an empty element for a stale end tag of this name.
    adds_element: bool,
    /// The holder whose end tag follows before any later published content.
    next: Option<usize>,
}

/// The first holder of a nested noscript in each kind of namespace, as positions in the list.
#[derive(Clone, Copy, Default)]
pub(crate) struct Holders {
    html: Option<usize>,
    foreign: Option<usize>,
}

impl Holders {
    /// The first holder of a noscript in this namespace.
    pub(crate) fn first(self, namespace: Namespace) -> Option<usize> {
        match namespace {
            Namespace::Html => self.html,
            Namespace::Svg | Namespace::Math => self.foreign,
        }
    }

    /// Extend the enclosing ends by the end tag of one element.
    /// `own` says what that end tag closes, and `closers` what it closes with the later ends.
    pub(crate) fn before(
        self,
        own: Closers,
        closers: Closers,
        name: &str,
        number: usize,
        list: &mut Vec<Holder>,
    ) -> Self {
        let mut first = |namespace| {
            let next = self.first(namespace);
            if own.closes(namespace) {
                list.push(Holder {
                    number,
                    adds_element: name == "p",
                    next,
                });
                Some(list.len() - 1)
            } else {
                next.filter(|_| closers.closes(namespace))
            }
        };
        Self {
            html: first(Namespace::Html),
            foreign: first(Namespace::Svg),
        }
    }
}

/// Whether the parser had closed the elements whose end tags must close a nested noscript.
/// `open` tells whether an element is around the noscript in the parsed tree.
pub(crate) fn stale(first: usize, list: &[Holder], open: impl Fn(usize) -> bool) -> bool {
    let mut position = Some(first);
    while let Some(holder) = position.and_then(|position| list.get(position)) {
        if open(holder.number) {
            return false;
        }
        if holder.adds_element {
            return true;
        }
        position = holder.next;
    }
    true
}
