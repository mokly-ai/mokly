//! Locate the top-level detail id and revision in a canonical preimage.

use std::ops::Range;

use serde::Deserialize;
use serde_json::value::RawValue;

use crate::detail_encoding::EncodeError;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DetailSlots<'a> {
    #[serde(borrow)]
    detail_id: &'a RawValue,
    #[serde(borrow)]
    revision: Option<&'a RawValue>,
}

pub(crate) type Slots = (Range<usize>, Option<Range<usize>>);

pub(crate) fn ranges(text: &str) -> Result<Slots, EncodeError> {
    let slots: DetailSlots<'_> = serde_json::from_str(text)?;
    let id = slots.detail_id.get();
    if id.len() != 66
        || !id.starts_with('"')
        || !id.ends_with('"')
        || !id.as_bytes()[1..65].iter().all(|byte| *byte == b'0')
        || slots.revision.is_some_and(|revision| revision.get() != "0")
    {
        return Err(EncodeError::Slots);
    }
    let start = offset(text, id) + 1;
    Ok((
        start..start + 64,
        slots.revision.map(|revision| {
            let start = offset(text, revision.get());
            start..start + 1
        }),
    ))
}

fn offset(text: &str, token: &str) -> usize {
    token.as_ptr() as usize - text.as_ptr() as usize
}
