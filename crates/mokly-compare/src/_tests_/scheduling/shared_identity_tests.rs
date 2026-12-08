//! The views of one comparison share one copy of each equal rule identity.

use std::sync::Arc;

use mokly_css::parsed_cache::MemoryParsedCss;

use crate::comparison::Engine;
use crate::comparison_policy::UncapturedPreparation;
use crate::comparison_views;
use crate::moves::Detector;

use super::mixed_fixture;

/// Two entries link the changed stylesheet, so two entry pairs change one rule.
const STYLED: [&str; 2] = ["styled", "restyled"];

#[test]
fn the_views_of_one_comparison_share_one_copy_of_an_equal_rule_identity() {
    let before = mixed_fixture::styled_generation(false, false, &STYLED);
    let after = mixed_fixture::styled_generation(true, false, &STYLED);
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
    let side = |declarations: &str| Some((vec![".styled".to_owned()], declarations.to_owned()));
    let changed = (side("color:red"), side("color:blue"));
    let entries = &after.catalogue().model.entries;
    let mut rules = Vec::new();
    for path in STYLED {
        let entry = entries
            .iter()
            .position(|entry| entry.metadata.path == path)
            .unwrap();
        let pair = plan
            .pairing
            .entries
            .iter()
            .position(|pair| pair.after == Some(entry))
            .unwrap();
        for view in &pairs[pair].views {
            let route = view.input.document.after_route.as_deref().unwrap();
            rules.extend(
                view.input
                    .observation
                    .rules
                    .iter()
                    .filter(|rule| *rule.identity == changed)
                    .map(|rule| (route, &rule.identity)),
            );
        }
    }
    assert_eq!(rules.len(), 8);
    let (first_route, first) = rules[0];
    for (route, identity) in &rules[1..] {
        assert!(
            Arc::ptr_eq(first, identity),
            "the rules of {first_route} and {route} hold two copies of one identity"
        );
    }
}
