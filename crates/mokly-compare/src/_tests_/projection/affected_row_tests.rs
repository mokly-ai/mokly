//! Affected rows retain the order of evidence that survives projection.

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::public_detail::{UsageRow, VisualKind};
use mokly_model::review_affected::{ConsumerKind, ReviewSide};

use crate::projection_affected;
use crate::projection_context::Context;

use super::support::{entry, result};
use super::workspace_tests::effect;

#[test]
fn affected_rows_count_uses_in_record_and_evidence_order_after_filtering() {
    let model = vec![
        entry("button", EntryKind::Component, None),
        entry("receipt", EntryKind::Screen, None),
        entry("archive", EntryKind::Screen, None),
    ];
    let mut result = result(model.clone(), model, vec![]);
    let mut receipt = effect("receipt", ConsumerKind::Screen);
    let mut desktop = receipt.evidence[0].clone();
    desktop.side = ReviewSide::After;
    let mut mobile = desktop.clone();
    mobile.context.viewport = Viewport::Mobile;
    mobile.via[0].instance_key = "b".repeat(64).into();
    let mut repeated_instance = mobile.clone();
    repeated_instance.context.viewport = Viewport::Desktop;
    receipt
        .evidence
        .extend([mobile, desktop.clone(), repeated_instance, desktop]);
    result.review.affected = vec![receipt, effect("archive", ConsumerKind::Screen)];

    let projected = projection_affected::index(&result, &Context::new(&result));
    assert_eq!(
        projected.rows["button"],
        [
            UsageRow {
                entry_path: "receipt".into(),
                entry_kind: VisualKind::Screen,
                title: "receipt".into(),
                viewport: Viewport::Mobile,
                color_scheme: ColorScheme::Light,
                instance_key: "b".repeat(64),
                direct: true,
                removed: false,
                comparison_eligible: true,
                instances: 2,
                views: 2,
            },
            UsageRow {
                entry_path: "archive".into(),
                entry_kind: VisualKind::Screen,
                title: "archive".into(),
                viewport: Viewport::Desktop,
                color_scheme: ColorScheme::Light,
                instance_key: "a".repeat(64),
                direct: true,
                removed: false,
                comparison_eligible: true,
                instances: 1,
                views: 1,
            },
        ],
    );
}
