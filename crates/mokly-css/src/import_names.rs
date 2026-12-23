//! Give a stylesheet processor the imports that Mokly selects, then restore the authored names.

use std::collections::BTreeMap;

use cssparser::serialize_string;

use crate::error::Result;
use crate::{paths, syntax};

/// Each selected import name, with the authored name that it replaces.
#[derive(Default)]
pub struct ImportNames {
    authored: BTreeMap<String, String>,
}

impl ImportNames {
    /// Rename each local import of `source` that `select` names. The rest of each rule stays.
    pub fn select(
        path: &str,
        source: &str,
        mut select: impl FnMut(&str) -> Result<Option<String>>,
    ) -> Result<(String, Self)> {
        let mut names = Self::default();
        let mut edits = Vec::new();
        for reference in imports(source).filter(|import| !paths::external(&import.value)) {
            if let Some(name) = select(&reference.value)? {
                edits.push(edit(source, &reference, &name));
                names.authored.insert(name, reference.value);
            }
        }
        Ok((syntax::replace(path, source, edits)?, names))
    }

    /// Give each selected import that the processor kept its authored name again.
    pub fn restore(&self, path: &str, text: String) -> Result<String> {
        if self.authored.is_empty() {
            return Ok(text);
        }
        let edits = imports(&text)
            .filter_map(|reference| {
                let name = self.authored.get(&reference.value)?;
                Some(edit(&text, &reference, name))
            })
            .collect();
        syntax::replace(path, &text, edits)
    }
}

fn imports(source: &str) -> impl Iterator<Item = syntax::Reference> {
    syntax::references(source)
        .into_iter()
        .filter(|reference| reference.import)
}

/// Keep the string or `url()` form, because an inlining plugin can treat them differently.
fn edit(source: &str, reference: &syntax::Reference, name: &str) -> (usize, usize, String) {
    let mut text = String::new();
    serialize_string(name, &mut text).expect("a string accepts each write");
    if !source[reference.start..].starts_with(['"', '\'']) {
        text = format!("url({text})");
    }
    (reference.start, reference.end, text)
}

#[cfg(test)]
#[path = "_tests_/import_names_tests.rs"]
mod import_names_tests;
