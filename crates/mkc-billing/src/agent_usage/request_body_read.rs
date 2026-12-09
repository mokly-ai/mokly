//! The visitors that count a request body as `serde_json` reads it.
//!
//! Each visitor folds the values of a list into one total and drops each
//! value at once, so no list grows with the body. `serde_json` decodes a
//! string or a key with an escape into one scratch buffer, and keeps one byte
//! for each level of a value that it skips, so a read also keeps a copy of
//! the longest such string and a byte for each level of nesting.

use std::fmt;
use std::marker::PhantomData;

use serde::Deserialize;
use serde::de::{Deserializer, Error, IgnoredAny, MapAccess, SeqAccess, Visitor};

use super::request_body::Scan;
use super::request_body_blocks::Block;

/// A value of a list that the reader counts.
pub(super) trait Counted {
    /// What the value adds to the total.
    fn scan(&self) -> Scan;
}

/// Fold each value of a list into one total.
pub(super) struct SumVisitor<T> {
    expected: &'static str,
    value: PhantomData<T>,
}

impl<T> SumVisitor<T> {
    pub(super) fn new(expected: &'static str) -> Self {
        Self {
            expected,
            value: PhantomData,
        }
    }
}

impl<'de, T: Deserialize<'de> + Counted> Visitor<'de> for SumVisitor<T> {
    type Value = Scan;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.expected)
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut items: A) -> Result<Scan, A::Error> {
        let mut total = Scan::default();
        while let Some(item) = items.next_element::<T>()? {
            total.add(item.scan());
        }
        Ok(total)
    }
}

/// Whether any value of a list meets a test, read to the end of the list.
pub(super) struct AnyVisitor<T> {
    expected: &'static str,
    test: fn(&T) -> bool,
}

impl<T> AnyVisitor<T> {
    pub(super) fn new(expected: &'static str, test: fn(&T) -> bool) -> Self {
        Self { expected, test }
    }
}

impl<'de, T: Deserialize<'de>> Visitor<'de> for AnyVisitor<T> {
    type Value = bool;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.expected)
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut items: A) -> Result<bool, A::Error> {
        let mut found = false;
        while let Some(item) = items.next_element::<T>()? {
            found |= (self.test)(&item);
        }
        Ok(found)
    }
}

/// A content value: text and an empty value count nothing, a list counts its
/// blocks, and an object, such as the result of a tool that the provider
/// runs, is an input whose tokens the body does not bound.
pub(super) struct ContentVisitor;

impl<'de> Visitor<'de> for ContentVisitor {
    type Value = Scan;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("text or a list of content blocks")
    }

    fn visit_str<E: Error>(self, _: &str) -> Result<Scan, E> {
        Ok(Scan::default())
    }

    fn visit_unit<E: Error>(self) -> Result<Scan, E> {
        Ok(Scan::default())
    }

    fn visit_seq<A: SeqAccess<'de>>(self, items: A) -> Result<Scan, A::Error> {
        SumVisitor::<Block>::new("a list of content blocks").visit_seq(items)
    }

    fn visit_map<A: MapAccess<'de>>(self, mut entries: A) -> Result<Scan, A::Error> {
        while entries.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
        Ok(Scan::unbounded_input())
    }
}

/// A type name that the reader compares with no copy, unless the name has an
/// escape.
pub(super) trait Tag: Sized {
    /// The kind that the name gives.
    fn from_tag(tag: &str) -> Self;
}

/// Read a type name as its kind, with no copy of a name that has no escape.
pub(super) fn tag<'de, D: Deserializer<'de>, K: Tag>(deserializer: D) -> Result<K, D::Error> {
    deserializer.deserialize_str(TagVisitor(PhantomData))
}

struct TagVisitor<K>(PhantomData<K>);

impl<K: Tag> Visitor<'_> for TagVisitor<K> {
    type Value = K;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a type name")
    }

    fn visit_str<E: Error>(self, value: &str) -> Result<K, E> {
        Ok(K::from_tag(value))
    }
}

/// The length in bytes of a JSON string, read with no copy when it has no
/// escapes.
#[derive(Clone, Copy)]
pub(super) struct TextLength(pub(super) u64);

impl<'de> Deserialize<'de> for TextLength {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_str(TextLengthVisitor)
    }
}

struct TextLengthVisitor;

impl Visitor<'_> for TextLengthVisitor {
    type Value = TextLength;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a string")
    }

    fn visit_str<E: Error>(self, value: &str) -> Result<TextLength, E> {
        u64::try_from(value.len())
            .map(TextLength)
            .or(Err(E::custom("string too long")))
    }
}
