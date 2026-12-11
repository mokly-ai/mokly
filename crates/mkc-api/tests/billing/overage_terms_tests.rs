//! Incompatible Stripe overage price and meter terms at startup.

use super::harness::Harness;
use super::overage_subscription_tests::stored_overage_item;
use super::review_fixes_support::{checkout_calls, field, live_workspace};
use super::stripe_double::EDITOR_PRICE;
use super::stripe_scenarios::PriceScenario;

#[test]
fn incompatible_overage_price_terms_stop_overage_at_startup() {
    for scenario in [
        PriceScenario::OverageQuantityTransform,
        PriceScenario::OverageIntervalCount,
        PriceScenario::InvalidMeterWindow,
        PriceScenario::InvalidMeterPayload,
    ] {
        let Some(app) = Harness::start_with_overage_writes(scenario, true) else {
            continue;
        };
        let workspace = live_workspace(&app, "Incompatible agent price", "evt_incompatibleprice");
        let calls = checkout_calls(&app);
        assert_eq!(calls.len(), 1, "{scenario:?}");
        assert_eq!(
            field(&calls[0], "line_items[0][price]"),
            Some(EDITOR_PRICE),
            "{scenario:?}"
        );
        assert_eq!(
            field(&calls[0], "line_items[1][price]"),
            None,
            "{scenario:?}"
        );
        assert_eq!(stored_overage_item(&app, &workspace), None, "{scenario:?}");
    }
}
