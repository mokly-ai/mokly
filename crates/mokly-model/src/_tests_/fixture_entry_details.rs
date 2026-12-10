//! The current members of `docs/protocol/fixtures/entry-details.json` as in-memory details.
//!
//! Only the tests of this crate and the `test-support` feature compile this module. The
//! in-memory validators and projections of this crate and the Serve tests take `EntryDetail`
//! values, so the module builds one literal for each current member, with the fields of its
//! family file.

use std::collections::BTreeMap;

use crate::axes::{ColorScheme, EntryKind};
use crate::controls::{ComponentControl, ControlInput};
use crate::public_detail::{DetailView, DocumentKey, EntryDetail};
use crate::public_index::True;
use crate::review::{EntryChangeReason, ReviewState};
use crate::usage::{ComponentRangeRecord, ComponentRangeTarget};

use self::fixture_entry_fields::{
    component, excluded, label_schema, member, screen, views, workspace,
};

#[path = "fixture_entry_fields.rs"]
mod fixture_entry_fields;

/// Each current member of the fixture, in file order.
pub fn current() -> Vec<EntryDetail> {
    let action = "57311d26854f59d04c70c6feb6054b2a9a248dc6d66bd006c2284ddf33ccfe70";
    let home = "dc87abfe48fc40defb14481644af96d0122ebb2da1c723b39cac92b832549453";
    let root = [ComponentRangeRecord {
        id: "r-0".into(),
        target: ComponentRangeTarget::Root,
        parent_id: None,
    }];
    let action_css = |view| DetailView {
        resource_evidence: Some(excluded("mockups/action.css")),
        ..view
    };
    let changed = |view| DetailView {
        state: Some(ReviewState::Changed),
        ..view
    };
    let [action_mobile, action_desktop] = views(
        &root,
        "56e815485c7d935a225b11e9d6f60e199bd9d3b5048cf315b58d1c62f7e1e7c0",
        "56c49b354eaa8c38f16656fcb3e8a2aa38eba456722b460929659a6671dccebb",
    );
    let default_views = views(
        &root,
        "19ddf7b8246b2b9114412ffb33fb768e3e67be42d06d4298ddb3bb712d5bec14",
        "e73b4f60e64f0bd2a7497b37e0b923b9901971edd04a35291e95ac8385ad37ee",
    );
    let [details_mobile, details_desktop] = views(
        &[],
        "a282a0c2b046764132df13d7f13aa58a0b4437941a954b5c1701469790ec3702",
        "33480e291c1486f186a51ab1537fbff8530115dd65a25c8f60af95e1fc8e6cc0",
    );
    let home_views = views(
        &[],
        "9ebd7dcb48a3c8d5aec1c62409102c48fd3661f5a50b2a7bd12771bde7fe320b",
        "e32173dccf953496455ba2edbff9a2dee0912f5da1f10f345055ca6b1d2c6c83",
    );
    let empty_views = views(
        &[],
        "d9798c8389f200a0f04c444de0947c699ade546a210ad491e9ebf4b4c8009e0d",
        "5556e2ea7cc8e8730ab2be57b2bd9711bd8d761051e3613b18ff643b7377acc0",
    );
    let label_control = ComponentControl {
        label: Some("Label".into()),
        description: None,
        input: ControlInput::Text { max_length: None },
    };
    vec![
        EntryDetail {
            prop_schema: Some(label_schema()),
            controls: Some(BTreeMap::from([("label".into(), label_control)])),
            control_order: Some(vec!["label".into()]),
            workspace: Some(workspace(false, true)),
            ..component(
                action,
                "components/action",
                "Action",
                "Go",
                [
                    DetailView {
                        same_document: Some(True),
                        ..action_mobile
                    },
                    action_desktop,
                ],
            )
        },
        component(
            action,
            "components/action/default",
            "Default",
            "Continue",
            default_views.map(action_css),
        ),
        EntryDetail {
            document_key: Some(
                "f85711f64c9215b6c902667ef6625c787d84a7334d826c219f4ef16dd716f219".into(),
            ),
            resource_evidence: Some(excluded("mockups/page.css")),
            ..member(
                "guide",
                EntryKind::Page,
                "ce8a9b8e5efdcefce3c5bfb01ede2ff19b8128e8704575ec094e73b9ed263795",
                "The printable guide.",
            )
        },
        EntryDetail {
            reasons: Some(vec![EntryChangeReason::Added]),
            document_keys: Some(vec![DocumentKey {
                color_scheme: ColorScheme::Light,
                document_key: "21fff8a8d83300fe1cbf68c45310f455559402348b964236610d53d81f59d2d3"
                    .into(),
            }]),
            ..member(
                "product",
                EntryKind::Document,
                "760478000ca930999ebe42d3456b7969ee364d51a7572d313b9a363d1c92dc61",
                "",
            )
        },
        EntryDetail {
            reasons: Some(vec![]),
            ..screen(
                "0f6d487aa003ecd6f4317827035fc170f12a13cc5341708cb52709ebbd4d991f",
                "product/browse/details",
                "Details",
                "Details for one item.",
                false,
                [action_css(details_mobile), details_desktop],
            )
        },
        EntryDetail {
            reasons: Some(vec![EntryChangeReason::Material]),
            ..screen(
                home,
                "product/browse/home",
                "Home",
                "The landing screen.",
                true,
                home_views.map(changed),
            )
        },
        screen(
            home,
            "product/browse/home/empty",
            "Empty",
            "The landing screen with no items.",
            false,
            empty_views,
        ),
        member(
            "tour",
            EntryKind::UseCase,
            "a55e5bd15e106ec4cd93804c1b0f9fdb8c4690846133bb276e023daf3e32a14a",
            "A walk through the product.",
        ),
    ]
}
