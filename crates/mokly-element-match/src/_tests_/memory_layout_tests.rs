//! Check that the fixed slot costs cover the 64-bit host layouts.

use std::any::type_name;
use std::mem::size_of;

use mokly_model::element_map::{ElementPlace, ElementRegion, ElementRow, ElementSource};
use mokly_model::element_map_memory::BudgetVec;

use crate::ElementMatch;
use crate::anchor_chain::Weight;
use crate::anchor_runs::Run;
use crate::anchors::Span;
use crate::regions::RegionPair;
use crate::rows::{Row, Signature};
use crate::scoring::{BestScores, Guess};
use crate::strings::StringId;

#[test]
fn fixed_slot_costs_cover_64_bit_record_layouts() {
    fits::<String>(24);
    fits::<ElementRegion>(64);
    fits::<ElementPlace>(24);
    fits::<ElementRow>(112);
    fits::<ElementSource>(24);
    fits::<usize>(8);
    fits::<Option<usize>>(16);
    fits::<StringId>(4);
    fits::<Option<u32>>(8);
    fits::<bool>(1);
    fits::<(&str, StringId)>(31);
    fits::<Row>(56);
    fits::<Signature>(32);
    fits::<BudgetVec<Row, 56>>(48);
    fits::<RegionPair>(96);
    fits::<Run>(48);
    fits::<Option<Run>>(56);
    fits::<Option<()>>(1);
    fits::<(Run, Run)>(96);
    fits::<(Span<'_>, Span<'_>)>(48);
    fits::<(usize, usize)>(16);
    fits::<Weight>(16);
    fits::<(usize, Weight)>(24);
    fits::<(Weight, Weight, usize)>(40);
    fits::<(StringId, u8)>(8);
    fits::<((StringId, u8), u32)>(16);
    fits::<(u8, Option<StringId>)>(16);
    fits::<((u8, Option<StringId>), usize)>(24);
    fits::<Option<&Row>>(8);
    fits::<ElementMatch>(16);
    fits::<Guess>(24);
    fits::<BestScores>(40);
}

fn fits<T>(slot: usize) {
    assert!(
        size_of::<T>() <= slot,
        "{} needs {} bytes, slot has {slot}",
        type_name::<T>(),
        size_of::<T>()
    );
}
