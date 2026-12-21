//! The Bun patch and catalog fields of a package manifest.
//!
//! Bun reads `patchedDependencies`, `catalog`, and `catalogs` at the top
//! level of a manifest, and `catalog` and `catalogs` also under `workspaces`.
//! Bun skips a catalog or patch value that is not a string and uses the other
//! values of the same field. A manifest that Bun never reads can also use
//! these names for the data of another tool. So a value of another shape does
//! not fail the parse: it names no path, and the check skips it.

use std::collections::BTreeMap;

use serde::Deserialize;
use serde::de::IgnoredAny;

/// String values by name: one catalog, or the patch files by package.
#[derive(Default, Deserialize)]
#[serde(transparent)]
pub(crate) struct Strings(Loose<BTreeMap<String, Loose<String>>>);

/// Named catalogs, each with its string values by package.
#[derive(Default, Deserialize)]
#[serde(transparent)]
pub(crate) struct Catalogs(Loose<BTreeMap<String, Strings>>);

/// A value in the shape that Bun reads, or any other value.
#[derive(Deserialize)]
#[serde(untagged)]
enum Loose<T> {
    Bun(T),
    Other(IgnoredAny),
}

impl<T: Default> Default for Loose<T> {
    fn default() -> Self {
        Self::Bun(T::default())
    }
}

impl<T> Loose<T> {
    fn get(&self) -> Option<&T> {
        match self {
            Self::Bun(value) => Some(value),
            Self::Other(_) => None,
        }
    }
}

impl Strings {
    /// Each string value, in name order.
    pub(crate) fn values(&self) -> impl Iterator<Item = &str> {
        self.0
            .get()
            .into_iter()
            .flat_map(BTreeMap::values)
            .filter_map(Loose::get)
            .map(String::as_str)
    }
}

impl Catalogs {
    /// Each string value of each named catalog.
    pub(crate) fn values(&self) -> impl Iterator<Item = &str> {
        self.0
            .get()
            .into_iter()
            .flat_map(BTreeMap::values)
            .flat_map(Strings::values)
    }
}
