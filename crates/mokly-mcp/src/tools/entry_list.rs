//! The JSON text of the entry list, within the bound of one answer.

use mokly_model::public_metadata::ChangesStatus;
use serde::Serialize;

use super::entries::EntryLine;

/// The most characters of the JSON text of one answer, so that a client keeps
/// the answer whole, as Claude Code does up to this size.
const ANSWER_LIMIT: usize = 50_000;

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
    let list = |kept: usize, omitted: Option<usize>| EntryList {
        revision,
        changes_status,
        entries: &entries[..kept],
        omitted,
        hint: omitted.map(|_| HINT),
    };
    let whole = serde_json::to_string(&list(entries.len(), None))?;
    if characters(&whole) <= ANSWER_LIMIT {
        return Ok(whole);
    }
    let empty = serde_json::to_string(&list(0, Some(entries.len())))?;
    let kept = fitting(entries, characters(&empty))?;
    serde_json::to_string(&list(kept, Some(entries.len() - kept)))
}

/// The number of first entries that fit in a cut answer. `empty` is the
/// length of the cut answer that holds no entry and omits each one. Each kept
/// entry adds its own text and a comma after the first, and it takes one from
/// the count of the others.
fn fitting(entries: &[EntryLine<'_>], empty: usize) -> Result<usize, serde_json::Error> {
    let total = entries.len();
    let mut length = empty;
    for (kept, entry) in entries.iter().enumerate() {
        let others = total - kept;
        let shorter_count = digits(others) - digits(others - 1);
        let next = length + usize::from(kept > 0) + characters(&serde_json::to_string(entry)?)
            - shorter_count;
        if next > ANSWER_LIMIT {
            return Ok(kept);
        }
        length = next;
    }
    Ok(total)
}

/// The characters of a text, as Rust counts them.
fn characters(text: &str) -> usize {
    text.chars().count()
}

/// The decimal digits of a count.
fn digits(count: usize) -> usize {
    count.checked_ilog10().map_or(1, |power| power as usize + 1)
}
