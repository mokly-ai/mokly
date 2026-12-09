//! Find unique equal runs that can anchor an edited gap.

use mokly_model::element_map_memory::BudgetVec;

use crate::anchor_chain::{self, Weight};
use crate::identities::{IdentityPairs, unique};
use crate::regions::RegionPair;
use crate::rows::{Row, Signature};
use crate::work::{AlignError, Work};

#[derive(Clone, Copy)]
pub(super) struct Run {
    signature: Signature,
    pub(super) start: usize,
    pub(super) len: usize,
}

fn runs<'rows>(
    rows: &'rows [Row],
    work: &mut Work,
) -> Result<impl Iterator<Item = Run> + use<'rows>, AlignError> {
    work.charge(rows.len())?;
    let mut start = 0;
    Ok(rows
        .chunk_by(|a, b| a.signature == b.signature)
        .map(move |group| {
            let offset = start;
            start += group.len();
            Run {
                signature: group[0].signature,
                start: offset,
                len: group.len(),
            }
        }))
}

/// With edits on both sides, anchor unique runs in every best ordered chain.
pub(super) fn ordered(
    earlier: &[Row],
    later: &[Row],
    pair: &RegionPair,
    identities: &mut Option<IdentityPairs>,
    work: &mut Work,
) -> Result<BudgetVec<(Run, Run), 96>, AlignError> {
    let mut earlier_runs = BudgetVec::<Run, 48>::new(&work.memory);
    earlier_runs.extend(runs(earlier, work)?)?;
    let earlier_keys =
        unique::<_, _, 32, 1>(earlier_runs.iter().map(|run| (run.signature, ())), work)?;
    let later_keys =
        unique::<_, _, 32, 56>(runs(later, work)?.map(|run| (run.signature, run)), work)?;
    let mut candidates = BudgetVec::new(&work.memory);
    for run in earlier_runs {
        work.lookup(earlier_keys.len())?;
        if earlier_keys.get(&run.signature) != Some(&Some(())) {
            continue;
        }
        work.lookup(later_keys.len())?;
        if let Some(&Some(other)) = later_keys.get(&run.signature)
            && run.len == other.len
        {
            candidates.push((run, other))?;
        }
    }
    work.charge(candidates.len())?;
    if candidates
        .windows(2)
        .all(|pair| pair[0].1.start < pair[1].1.start)
    {
        return Ok(candidates);
    }

    let identities = IdentityPairs::get_or_build(identities, pair, work)?;
    work.charge(candidates.len())?;
    let mut weights = BudgetVec::<_, 24>::with_capacity(&work.memory, candidates.len())?;
    for (old, new) in &candidates {
        // A repeated signature cannot have a unique identity in its region.
        let identified = old.len == 1
            && identities.contains(earlier[old.start].number, later[new.start].number, work)?;
        weights.push((
            new.start,
            Weight {
                without_identity: old.len - usize::from(identified),
                rows: old.len,
            },
        ))?;
    }
    let shared = anchor_chain::shared(&weights, work)?;
    work.charge(candidates.len())?;
    let mut shared = shared.into_iter();
    candidates.retain(|_| shared.next() == Some(true));
    Ok(candidates)
}
