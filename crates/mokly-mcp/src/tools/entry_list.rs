//! The JSON text of the entry list, within the bound of one answer.

use mokly_model::public_metadata::ChangesStatus;
use serde::Serialize;

use super::answer_size::{self, AnswerSize};
use super::entries::EntryLine;

/// The text that tells the agent how to reach the entries that a cut answer
/// leaves out.
const HINT: &str = "Give query to narrow the list, such as a folder of the paths.";

/// The text of the tool: one compact JSON object.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EntryList<'a, 'b> {
    revision: u64,
    changes_status: ChangesStatus,
    entries: &'a [EntryLine<'b>],
    #[serde(skip_serializing_if = "Option::is_none")]
    omitted: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    hint: Option<&'static str>,
}

/// The JSON text of `entries`, in their order. When the whole list passes
/// 50,000 characters, the text keeps the first entries that fit, whole, and
/// adds the number of the others in `omitted` and the hint.
pub(super) fn text(
    revision: u64,
    changes_status: ChangesStatus,
    entries: &[EntryLine<'_>],
) -> Result<String, serde_json::Error> {
    let list = |entries, omitted: Option<usize>| EntryList {
        revision,
        changes_status,
        entries,
        omitted,
        hint: omitted.map(|_| HINT),
    };
    let whole = serde_json::to_string(&list(entries, None))?;
    if answer_size::fits(&whole) {
        return Ok(whole);
    }
    let empty = serde_json::to_string(&list(&[][..], Some(entries.len())))?;
    let mut size = AnswerSize::new(&empty, entries.len());
    let kept = size.keep(entries)?;
    serde_json::to_string(&list(kept, Some(size.omitted())))
}
