//! Find equal rows with an unambiguous position in both region sequences.

use std::ops::Range;

use crate::anchor_chain::{self, Weight};
use crate::identities::{IdentityPairs, unique};
use crate::rows::{Row, Signature};

#[derive(Clone, Copy)]
struct Span<'a, 'map> {
    rows: &'a [Row<'map>],
    offset: usize,
}

impl<'a, 'map> Span<'a, 'map> {
    fn slice(self, range: Range<usize>) -> Option<Self> {
        let offset = self.offset + range.start;
        self.rows.get(range).map(|rows| Self { rows, offset })
    }
}

pub(super) fn find<'evidence>(
    earlier: &[Row<'_>],
    later: &[Row<'_>],
    identities: impl Fn() -> &'evidence IdentityPairs,
) -> Vec<(usize, usize)> {
    let mut anchors = Vec::new();
    let mut gaps = vec![(
        Span {
            rows: earlier,
            offset: 0,
        },
        Span {
            rows: later,
            offset: 0,
        },
    )];
    while let Some((earlier, later)) = gaps.pop() {
        if earlier.rows.is_empty() || later.rows.is_empty() {
            continue;
        }
        if anchor_subsequence(earlier, later, &mut anchors) {
            continue;
        }
        let runs = ordered_runs(earlier.rows, later.rows, &identities);
        if runs.is_empty() {
            continue;
        }
        let (mut old_start, mut new_start) = (0, 0);
        for (old, new) in runs {
            if let Some(gap) = earlier
                .slice(old_start..old.start)
                .zip(later.slice(new_start..new.start))
            {
                gaps.push(gap);
            }
            anchors.extend((0..old.len).map(|index| {
                (
                    earlier.offset + old.start + index,
                    later.offset + new.start + index,
                )
            }));
            old_start = old.start + old.len;
            new_start = new.start + new.len;
        }
        if let Some(gap) = earlier
            .slice(old_start..earlier.rows.len())
            .zip(later.slice(new_start..later.rows.len()))
        {
            gaps.push(gap);
        }
    }
    anchors.sort_unstable();
    anchors
}

/// For an insertion or deletion, the first and last embeddings bound every
/// valid placement of each row. Only their common pairs are certain.
fn anchor_subsequence(
    earlier: Span<'_, '_>,
    later: Span<'_, '_>,
    anchors: &mut Vec<(usize, usize)>,
) -> bool {
    let earlier_is_shorter = earlier.rows.len() <= later.rows.len();
    let (short, long) = if earlier_is_shorter {
        (earlier, later)
    } else {
        (later, earlier)
    };
    let Some(first) = embedding(short.rows.iter(), long.rows.iter().enumerate()) else {
        return false;
    };
    let Some(last) = embedding(short.rows.iter().rev(), long.rows.iter().enumerate().rev()) else {
        return false;
    };
    for (index, (first, last)) in first.into_iter().zip(last.into_iter().rev()).enumerate() {
        if first == last {
            let short_index = short.offset + index;
            let long_index = long.offset + first;
            anchors.push(if earlier_is_shorter {
                (short_index, long_index)
            } else {
                (long_index, short_index)
            });
        }
    }
    true
}

fn embedding<'a, 'map: 'a>(
    short: impl Iterator<Item = &'a Row<'map>>,
    mut long: impl Iterator<Item = (usize, &'a Row<'map>)>,
) -> Option<Vec<usize>> {
    short
        .map(|row| {
            row.signature.tag_and_namespace()?;
            long.find_map(|(index, candidate)| {
                (row.signature == candidate.signature).then_some(index)
            })
        })
        .collect()
}

#[derive(Clone, Copy)]
struct Run<'a> {
    signature: Signature<'a>,
    start: usize,
    len: usize,
}

fn runs<'a, 'rows>(rows: &'rows [Row<'a>]) -> impl Iterator<Item = Run<'a>> + use<'a, 'rows> {
    let mut start = 0;
    rows.chunk_by(|a, b| a.signature == b.signature)
        .filter_map(move |group| {
            let offset = start;
            start += group.len();
            let signature = group.first()?.signature;
            signature.tag_and_namespace()?;
            Some(Run {
                signature,
                start: offset,
                len: group.len(),
            })
        })
}

/// With edits on both sides, anchor unique runs in every best ordered chain.
fn ordered_runs<'a, 'evidence>(
    earlier: &[Row<'a>],
    later: &[Row<'a>],
    identities: impl Fn() -> &'evidence IdentityPairs,
) -> Vec<(Run<'a>, Run<'a>)> {
    let earlier_runs: Vec<_> = runs(earlier).collect();
    let earlier_keys = unique(earlier_runs.iter().map(|run| (run.signature, ())));
    let later_keys = unique(runs(later).map(|run| (run.signature, run)));
    let candidates: Vec<_> = earlier_runs
        .into_iter()
        .filter_map(|run| {
            earlier_keys.get(&run.signature).copied().flatten()?;
            let other = later_keys.get(&run.signature).copied().flatten()?;
            (run.len == other.len).then_some((run, other))
        })
        .collect();
    if candidates
        .windows(2)
        .all(|pair| pair[0].1.start < pair[1].1.start)
    {
        return candidates;
    }

    let identities = identities();
    let weights: Vec<_> = candidates
        .iter()
        .map(|(old, new)| {
            // Repeated equal rows cannot have a unique identity in their region.
            let identified = old.len == 1
                && identities.contains(earlier[old.start].number, later[new.start].number);
            (
                new.start,
                Weight {
                    without_identity: old.len - usize::from(identified),
                    rows: old.len,
                },
            )
        })
        .collect();
    candidates
        .into_iter()
        .zip(anchor_chain::shared(&weights))
        .filter_map(|(candidate, shared)| shared.then_some(candidate))
        .collect()
}
