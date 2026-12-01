//! Equal phase records avoid repeated hash and encoding work after source edits.

use std::sync::Arc;

use mokly_model::axes::ColorScheme;
use mokly_model::public_metadata::ChangesStatus;
use mokly_test_support::capture::Trace;

use crate::changes::ChangeToken;
use crate::detail_encoding::EncodedDetails;
use crate::evidence;
use crate::publication::{Publications, SharedPublication};
use crate::publication_support::ready;
use crate::snapshot::SnapshotFactory;

use super::support::{accepted, graph, input, projector};

#[test]
fn repeated_edit_phases_do_not_build_equal_details_again_at_either_catalogue_size() {
    for count in [4, 16] {
        let traces = Trace::default();
        traces.in_scope(|| {
            let builds = || traces.closed("detail.build").len();
            let projector = projector();
            let generation = |edit, variant_edit| {
                graph(count, edit, 0, None, ColorScheme::Light, Some(variant_edit))
            };
            let mut current = projector.create(generation(0, 0), input(1)).unwrap();
            assert_eq!(builds(), count);
            for edit in 0..3 {
                let before = builds();
                if edit > 0 {
                    current = projector
                        .replace(
                            generation(edit, 0),
                            input(current.index.revision + 1),
                            &current,
                        )
                        .unwrap();
                }
                assert_eq!(
                    builds() - before,
                    0,
                    "{count} families, edit {edit}: rebuild"
                );
                let before = builds();
                let updates = current
                    .routes
                    .iter()
                    .map(|route| (route.route.clone(), ready()))
                    .collect::<Vec<_>>();
                let completed = evidence::complete(&current, &updates, &EncodedDetails).unwrap();
                assert_eq!(completed.is_some(), edit == 0);
                if let Some(next) = completed {
                    current = next;
                }
                assert_eq!(current.completed.len(), (count + 2) * 2);
                assert_eq!(
                    builds() - before,
                    if edit == 0 { count } else { 0 },
                    "{count} families, edit {edit}: usage"
                );
                let before = builds();
                let shared = SharedPublication::new(current.clone());
                assert!(
                    shared
                        .changes(
                            &current,
                            ChangesStatus::Ready,
                            Some(accepted(count, edit, true)),
                            &ChangeToken::default(),
                            None
                        )
                        .unwrap()
                );
                current = shared.current();
                assert_eq!(
                    builds() - before,
                    if edit == 0 { count } else { 0 },
                    "{count} families, edit {edit}: ready Changes"
                );
                let before = builds();
                let mut statuses = Vec::new();
                for status in [
                    ChangesStatus::Preparing,
                    ChangesStatus::Pending,
                    ChangesStatus::Disabled,
                ] {
                    assert!(
                        shared
                            .changes(&current, status, None, &ChangeToken::default(), None)
                            .unwrap()
                    );
                    current = shared.current();
                    statuses.push(current.clone());
                }
                assert_eq!(
                    builds() - before,
                    0,
                    "{count} families, edit {edit}: status Changes"
                );
                for (path, detail) in &current.details {
                    assert!(
                        Arc::ptr_eq(detail, &statuses[0].details[path]),
                        "{count} families, edit {edit}: {path} shares the equal status detail"
                    );
                }
            }
            let before = builds();
            let variant_changed = projector
                .replace(
                    generation(3, 1),
                    input(current.index.revision + 1),
                    &current,
                )
                .unwrap();
            assert_eq!(
                builds() - before,
                1,
                "an edit to a variant rebuilds only its family"
            );
            assert_ne!(
                variant_changed.details["screen-0"].detail_id,
                current.details["screen-0"].detail_id
            );
            assert_eq!(
                variant_changed.details["screen-0/z-variant"].detail_id,
                variant_changed.details["screen-0"].detail_id
            );
            assert!(Arc::ptr_eq(
                &variant_changed.details["screen-1"],
                &current.details["screen-1"]
            ));
            let file = &variant_changed.files[&crate::detail_family::route("screen-0")];
            let bytes = file.bytes_at(variant_changed.index.revision);
            let content =
                mokly_model::readers::detail(std::str::from_utf8(&bytes).unwrap()).unwrap();
            assert_eq!(
                content
                    .iter()
                    .map(|entry| entry.entry.path.as_str())
                    .collect::<Vec<_>>(),
                ["screen-0", "screen-0/z-variant", "screen-0/a-variant"]
            );
        });
    }
}
