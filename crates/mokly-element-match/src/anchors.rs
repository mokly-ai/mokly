//! Find equal rows with an unambiguous position in both region sequences.

use std::ops::Range;

use mokly_model::element_map_memory::BudgetVec;

use crate::anchor_runs;
use crate::identities::IdentityPairs;
use crate::regions::RegionPair;
use crate::rows::Row;
use crate::work::{AlignError, Work};

#[derive(Clone, Copy)]
pub(super) struct Span<'rows> {
    rows: &'rows [Row],
    offset: usize,
}

impl<'rows> Span<'rows> {
    fn slice(self, range: Range<usize>) -> Self {
        Self {
            offset: self.offset + range.start,
            rows: &self.rows[range],
        }
    }
}

pub(super) fn find(
    pair: &RegionPair,
    identities: &mut Option<IdentityPairs>,
    work: &mut Work,
) -> Result<BudgetVec<(usize, usize), 16>, AlignError> {
    let mut anchors = BudgetVec::new(&work.memory);
    let mut gaps = BudgetVec::<_, 48>::new(&work.memory);
    gaps.push((
        Span {
            rows: &pair.earlier,
            offset: 0,
        },
        Span {
            rows: &pair.later,
            offset: 0,
        },
    ))?;
    while let Some((earlier, later)) = gaps.pop() {
        work.charge(1)?;
        if earlier.rows.is_empty() || later.rows.is_empty() {
            continue;
        }
        if anchor_subsequence(earlier, later, &mut anchors, work)? {
            continue;
        }
        let runs = anchor_runs::ordered(earlier.rows, later.rows, pair, identities, work)?;
        if runs.is_empty() {
            continue;
        }
        let (mut old_start, mut new_start) = (0, 0);
        for (old, new) in runs {
            work.charge(1 + old.len)?;
            gaps.push((
                earlier.slice(old_start..old.start),
                later.slice(new_start..new.start),
            ))?;
            anchors.extend((0..old.len).map(|index| {
                (
                    earlier.offset + old.start + index,
                    later.offset + new.start + index,
                )
            }))?;
            old_start = old.start + old.len;
            new_start = new.start + new.len;
        }
        gaps.push((
            earlier.slice(old_start..earlier.rows.len()),
            later.slice(new_start..later.rows.len()),
        ))?;
    }
    work.charge(anchors.len())?;
    if !anchors.is_sorted() {
        work.sort(anchors.len())?;
        anchors.sort_unstable();
    }
    Ok(anchors)
}

/// For an insertion or deletion, the first and last embeddings bound every
/// valid placement of each row. Only their common pairs are certain.
fn anchor_subsequence(
    earlier: Span<'_>,
    later: Span<'_>,
    anchors: &mut BudgetVec<(usize, usize), 16>,
    work: &mut Work,
) -> Result<bool, AlignError> {
    let earlier_is_shorter = earlier.rows.len() <= later.rows.len();
    let (short, long) = if earlier_is_shorter {
        (earlier, later)
    } else {
        (later, earlier)
    };
    let Some(first) = embedding(short.rows.iter(), long.rows.iter().enumerate(), work)? else {
        return Ok(false);
    };
    let Some(last) = embedding(
        short.rows.iter().rev(),
        long.rows.iter().enumerate().rev(),
        work,
    )?
    else {
        return Ok(false);
    };
    work.charge(first.len())?;
    for (index, (first, last)) in first.into_iter().zip(last.into_iter().rev()).enumerate() {
        if first == last {
            let short_index = short.offset + index;
            let long_index = long.offset + first;
            anchors.push(if earlier_is_shorter {
                (short_index, long_index)
            } else {
                (long_index, short_index)
            })?;
        }
    }
    Ok(true)
}

fn embedding<'rows>(
    short: impl Iterator<Item = &'rows Row>,
    mut long: impl Iterator<Item = (usize, &'rows Row)>,
    work: &mut Work,
) -> Result<Option<BudgetVec<usize, 8>>, AlignError> {
    let mut indices = BudgetVec::new(&work.memory);
    for row in short {
        work.charge(1)?;
        loop {
            let Some((index, candidate)) = long.next() else {
                return Ok(None);
            };
            work.charge(1)?;
            if row.signature == candidate.signature {
                indices.push(index)?;
                break;
            }
        }
    }
    Ok(Some(indices))
}
