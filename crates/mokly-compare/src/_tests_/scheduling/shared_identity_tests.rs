//! The views of one comparison share one copy of each equal rule identity.

use std::sync::Arc;

use mokly_css::parsed_cache::MemoryParsedCss;

use crate::comparison::Engine;
use crate::comparison_policy::UncapturedPreparation;
use crate::comparison_views;
use crate::moves::Detector;

use super::mixed_fixture;

#[test]
fn the_views_of_one_comparison_share_one_copy_of_an_equal_rule_identity() {
    let before = mixed_fixture::generation(false, false);
    let after = mixed_fixture::generation(true, false);
    after.render_all().unwrap();
    let engine = Engine {
        moves: Arc::new(Detector),
        css: Arc::new(MemoryParsedCss::new(4096)),
    };
    let plan = engine.plan_comparison([&before, &after]).unwrap();
    let pairs = comparison_views::collect(
        &plan.pairing,
        [before.clone(), after.clone()],
        &plan.paths,
        plan.memo.as_ref(),
        plan.plans.each_ref(),
        None,
        (UncapturedPreparation::Ordered, None),
    )
    .unwrap();
    let styled = after
        .catalogue()
        .model
        .entries
        .iter()
        .position(|entry| entry.metadata.path == "styled")
        .unwrap();
    let pair = plan
        .pairing
        .entries
        .iter()
        .position(|pair| pair.after == Some(styled))
        .unwrap();
    let side = |declarations: &str| Some((vec![".styled".to_owned()], declarations.to_owned()));
    let changed = (side("color:red"), side("color:blue"));
    let identities: Vec<_> = pairs[pair]
        .views
        .iter()
        .flat_map(|view| &view.input.observation.rules)
        .filter(|rule| *rule.identity == changed)
        .map(|rule| &rule.identity)
        .collect();
    assert_eq!(identities.len(), 4);
    for (left, first) in identities.iter().enumerate() {
        for (right, second) in identities.iter().enumerate().skip(left + 1) {
            assert!(
                Arc::ptr_eq(first, second),
                "styled rules {left} and {right} hold two copies of one identity"
            );
        }
    }
}
