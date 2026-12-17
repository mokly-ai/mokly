//! Decode the request ID first so a type decoding error still gets an answer.

use std::borrow::Cow;
use std::fmt;
use std::marker::PhantomData;

use serde::de::{Error, IgnoredAny, MapAccess, Visitor};
use serde::{Deserialize, Deserializer};

/// The actions that a host request can carry in this milestone.
#[derive(Debug, Eq, PartialEq)]
pub(super) enum Action {
    /// Interrupt the current serve retry delay, if there is one.
    StartServe,
    /// Answer with invalid-request for a missing, non-string, or unreadable type.
    Invalid,
    /// Answer with unknown-request for an unsupported type string.
    Unknown,
}

/// One request with a readable ID.
#[derive(Debug, Eq, PartialEq)]
pub(super) struct Request {
    /// The opaque string chosen by the program.
    pub(super) id: String,
    /// The action to take after reading the request.
    pub(super) action: Action,
}

/// Distinguish type strings from other JSON values.
#[derive(Deserialize)]
#[serde(untagged)]
enum Kind {
    /// A type name to classify.
    Text(String),
    /// A non-string type value.
    Other(IgnoredAny),
}

impl Request {
    /// Read one complete line. Ignore lines without a string ID.
    ///
    /// Check the JSON syntax before reading the member names as bytes. The
    /// byte reader accepts raw control characters that JSON strings forbid.
    pub(super) fn parse(line: &[u8]) -> Option<Self> {
        let line = str::from_utf8(line).ok()?;
        serde_json::from_str::<IgnoredAny>(line).ok()?;
        let id = read_field(line, "id").ok().flatten()?;
        let kind = read_field::<Option<Kind>>(line, "type")
            .ok()
            .flatten()
            .flatten();
        let action = match kind {
            Some(Kind::Text(kind)) if kind == "start-serve" => Action::StartServe,
            Some(Kind::Text(_)) => Action::Unknown,
            Some(Kind::Other(_)) | None => Action::Invalid,
        };
        Some(Self { id, action })
    }
}

/// Decode one member of the object and ignore the other members.
fn read_field<'de, T: Deserialize<'de>>(
    line: &'de str,
    name: &'static str,
) -> serde_json::Result<Option<T>> {
    serde_json::Deserializer::from_str(line).deserialize_map(FieldVisitor {
        name,
        value: PhantomData,
    })
}

struct FieldVisitor<T> {
    name: &'static str,
    value: PhantomData<T>,
}

impl<'de, T: Deserialize<'de>> Visitor<'de> for FieldVisitor<T> {
    type Value = Option<T>;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a request object")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut fields: A) -> Result<Self::Value, A::Error> {
        let mut value = None;
        while let Some(MemberName(name)) = fields.next_key()? {
            if name == self.name.as_bytes() {
                if value.is_some() {
                    return Err(A::Error::duplicate_field(self.name));
                }
                value = Some(fields.next_value()?);
            } else {
                fields.next_value::<IgnoredAny>()?;
            }
        }
        Ok(value)
    }
}

/// Decode a member name without requiring valid Unicode code points.
struct MemberName<'de>(Cow<'de, [u8]>);

impl<'de> Deserialize<'de> for MemberName<'de> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_bytes(MemberNameVisitor)
    }
}

struct MemberNameVisitor;

impl<'de> Visitor<'de> for MemberNameVisitor {
    type Value = MemberName<'de>;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a JSON member name")
    }

    fn visit_borrowed_bytes<E: Error>(self, bytes: &'de [u8]) -> Result<Self::Value, E> {
        Ok(MemberName(Cow::Borrowed(bytes)))
    }

    fn visit_bytes<E: Error>(self, bytes: &[u8]) -> Result<Self::Value, E> {
        Ok(MemberName(Cow::Owned(bytes.to_vec())))
    }
}

#[cfg(test)]
#[path = "_tests_/requests_tests.rs"]
mod requests_tests;
