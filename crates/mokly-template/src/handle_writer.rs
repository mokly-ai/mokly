//! Issue value handles and bind the ones written to their rendered byte offsets.

use std::collections::BTreeSet;
use std::sync::{Arc, Mutex, PoisonError};

use minijinja::value::ValueKind;
use minijinja::{Error, ErrorKind, State, Value};
use mokly_model::data::Props;
use mokly_model::material::{digest, props_key};

use crate::context::is_absent;
use crate::control_attributes::is_control_attribute;
use crate::format::escape_raw_text;
use crate::handle_data::data_value;
use crate::rendered::{HandleTable, HandleValue};
use crate::value_path::is_condition;

#[cfg(test)]
#[path = "_tests_/handle_writer_tests.rs"]
mod handle_writer_tests;

const INDEX_WIDTH: usize = 8;
const PROOF_WIDTH: usize = 24;
const TOKEN_WIDTH: usize = INDEX_WIDTH + PROOF_WIDTH;

pub(crate) struct HandleWriter {
    private: Arc<str>,
    proof_prefix: String,
    seed: String,
    non_boolean_paths: Arc<BTreeSet<usize>>,
    issued: Mutex<Vec<Issued>>,
}

struct Issued {
    token: String,
    path: String,
    value: Arc<HandleValue>,
}

impl HandleWriter {
    pub(crate) fn new(
        private: &Arc<str>,
        body_key: &str,
        props: &Props,
        non_boolean_paths: &Arc<BTreeSet<usize>>,
    ) -> Self {
        Self {
            private: Arc::clone(private),
            proof_prefix: format!("{private}:t"),
            seed: format!("{body_key}:{}", props_key(props)),
            non_boolean_paths: Arc::clone(non_boolean_paths),
            issued: Mutex::default(),
        }
    }

    pub(crate) fn attribute(
        &self,
        state: &State<'_, '_>,
        name: &str,
        value: &Value,
        path: &str,
        offset: usize,
    ) -> Result<Value, Error> {
        let result = if is_condition(name) {
            if self.non_boolean_paths.contains(&offset) {
                return Err(Error::new(
                    ErrorKind::NonPrimitive,
                    "mokly-if prop path must have a boolean schema",
                ));
            }
            if value.kind() != ValueKind::Bool && !is_absent(value) {
                return Err(Error::new(
                    ErrorKind::NonPrimitive,
                    "mokly-if value must be boolean",
                ));
            }
            HandleValue::Condition(value.is_true())
        } else if is_control_attribute(name) {
            let path = escape_raw_text(path);
            return Ok(Value::from_safe_string(format!("{name}=\"${path}\"")));
        } else if is_absent(value) {
            HandleValue::OmitAttribute
        } else {
            HandleValue::Prop(data_value(state, value)?)
        };

        let mut issued = self.issued.lock().unwrap_or_else(PoisonError::into_inner);
        let index = issued.len();
        let proof = digest(format!("{}:{index}", self.seed).as_bytes());
        let token = format!(
            "{}{index:0INDEX_WIDTH$x}{}>",
            self.proof_prefix,
            &proof[..PROOF_WIDTH]
        );
        let text = format!("{name}=\"{token}\"");
        issued.push(Issued {
            token,
            path: format!("${path}"),
            value: Arc::new(result),
        });
        Ok(Value::from_safe_string(text))
    }

    /// Captured markup, including macros, can carry issued tokens to the final output.
    /// Keep only the issued forms that reach an attribute position. Replace them with
    /// equal-width, deterministic tokens so that output spans stay valid.
    pub(crate) fn finish(&self, text: &mut String) -> HandleTable {
        let issued = self.issued.lock().unwrap_or_else(PoisonError::into_inner);
        let mut handles = HandleTable::default();
        if issued.is_empty() {
            return handles;
        }
        let sites: Vec<_> = text
            .match_indices(&self.proof_prefix)
            .filter_map(|(start, _)| self.find(text, &issued, start))
            .collect();
        for (index, (start, end, issue)) in sites.into_iter().enumerate() {
            let token = format!("{}:v{index:0TOKEN_WIDTH$x}>", self.private);
            text.replace_range(start..end, &token);
            handles.record(start, token, issue.path.clone(), Arc::clone(&issue.value));
        }
        handles
    }

    fn find<'a>(
        &self,
        text: &str,
        issued: &'a [Issued],
        start: usize,
    ) -> Option<(usize, usize, &'a Issued)> {
        let content = start + self.proof_prefix.len();
        let index = usize::from_str_radix(text.get(content..content + INDEX_WIDTH)?, 16).ok()?;
        let issue = issued.get(index)?;
        let end = start + issue.token.len();
        let bytes = text.as_bytes();
        (bytes.get(start.checked_sub(1)?) == Some(&b'"')
            && bytes.get(end) == Some(&b'"')
            && text.get(start..end)? == issue.token)
            .then_some((start, end, issue))
    }
}
