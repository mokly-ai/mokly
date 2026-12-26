//! Carry verified handle occurrences through HTML5 tree construction.

use std::mem::size_of;

use mokly_catalogue::template_render::{HandleTable, HandleValue};

use crate::tree::{Attribute, AttributeHandles};

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct AttributeHandle {
    name: String,
    start: usize,
    token: String,
}

pub(crate) fn mark(handles: &HandleTable, value: &str, start: usize) -> Option<String> {
    let path = handles.authored_path(value, start)?;
    Some(marker(start, value, path))
}

/// Only the sink can add a NUL prefix after the HTML tokenizer replaces input NULs.
fn marker(start: usize, value: &str, path: &str) -> String {
    format!("\0{start}\0{value}\0{path}")
}

impl AttributeHandles {
    pub(crate) fn restore_text(&mut self, attribute: &mut Attribute) {
        let Some((start, rest)) = attribute
            .value
            .strip_prefix('\0')
            .and_then(|value| value.split_once('\0'))
        else {
            return;
        };
        let (Ok(start), Some((token, path))) = (start.parse(), rest.split_once('\0')) else {
            return;
        };
        self.0.push(AttributeHandle {
            name: attribute.name.clone(),
            start,
            token: token.into(),
        });
        attribute.value = path.into();
    }

    pub(crate) fn mark_reparsed(&self, name: &str, path: &str) -> Option<String> {
        let handle = self
            .0
            .iter()
            .find(|handle| handle.name.eq_ignore_ascii_case(name))?;
        Some(marker(handle.start, &handle.token, path))
    }

    pub(crate) fn resolve<'a>(
        &self,
        table: Option<&'a HandleTable>,
        name: &str,
    ) -> Option<&'a HandleValue> {
        let handle = self.0.iter().find(|handle| handle.name == name)?;
        table?.resolve(&handle.token, handle.start)
    }

    pub(crate) fn remove(&mut self, name: &str) {
        self.0.retain(|handle| handle.name != name);
    }

    pub(crate) fn heap_bytes(&self) -> usize {
        self.0.capacity() * size_of::<AttributeHandle>()
            + self
                .0
                .iter()
                .map(|handle| handle.name.capacity() + handle.token.capacity())
                .sum::<usize>()
    }
}
