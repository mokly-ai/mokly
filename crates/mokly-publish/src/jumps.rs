//! The text that a secret match can leave out between two bytes that it reads,
//! such as text that a terminal line does not print.

use std::ops::Range;

/// Text that a match can leave out between two bytes that it reads. A match
/// can also start or end inside the text, and it then reads the text there.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Jump {
    /// Text that a match reads whole or leaves out whole.
    Over(Range<usize>),
    /// Two spellings of the same place, the second directly after the first.
    /// A match that goes on past the place reads exactly one of them. Neither
    /// spelling is empty. A jump inside the first spelling is allowed.
    OneOf {
        /// The range of the first spelling.
        first: Range<usize>,
        /// The range of the second spelling.
        second: Range<usize>,
    },
}

/// The places where a match can go on after each place that it reached.
#[derive(Default)]
pub(crate) struct Links {
    /// The links, sorted by the place that they leave.
    links: Vec<Link>,
}

/// One step of a match over text that it leaves out.
#[derive(Clone, Copy)]
struct Link {
    from: usize,
    to: usize,
    kind: LinkKind,
}

#[derive(Clone, Copy, Eq, PartialEq)]
enum LinkKind {
    /// The match can leave the text out, and then other text after it.
    Over,
    /// The match leaves the first spelling out, so it reads the second.
    Second,
    /// The match read the first spelling, so it leaves the second out.
    PastSecond,
}

impl Links {
    /// Build the links of the jumps, which can be in any order. A jump over
    /// no text gives no link.
    pub(crate) fn new(jumps: &[Jump]) -> Self {
        let mut links = Vec::with_capacity(jumps.len());
        for jump in jumps {
            match jump {
                Jump::Over(range) => links.push(Link {
                    from: range.start,
                    to: range.end,
                    kind: LinkKind::Over,
                }),
                Jump::OneOf { first, second } => links.extend([
                    Link {
                        from: first.start,
                        to: second.start,
                        kind: LinkKind::Second,
                    },
                    Link {
                        from: second.start,
                        to: second.end,
                        kind: LinkKind::PastSecond,
                    },
                ]),
            }
        }
        links.retain(|link| link.from < link.to);
        links.sort_by_key(|link| link.from);
        Self { links }
    }

    /// Return each place where a match can read its next byte after it read
    /// the bytes up to `end`, in order: `end` itself, except between two
    /// spellings, and each place that jumps from there reach.
    pub(crate) fn after(&self, end: usize) -> Vec<usize> {
        let mut places = Vec::new();
        let mut pending = vec![end];
        while let Some(place) = pending.pop() {
            let links = self.from(place);
            let past = links.iter().find(|link| link.kind == LinkKind::PastSecond);
            if let Some(past) = past {
                pending.push(past.to);
                continue;
            }
            places.push(place);
            for link in links {
                if link.kind == LinkKind::Over {
                    pending.push(link.to);
                } else {
                    places.push(link.to);
                }
            }
        }
        places.sort_unstable();
        places.dedup();
        places
    }

    /// Return the links that leave `place`.
    fn from(&self, place: usize) -> &[Link] {
        let start = self.links.partition_point(|link| link.from < place);
        let end = self.links.partition_point(|link| link.from <= place);
        &self.links[start..end]
    }
}
