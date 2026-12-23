//! The components and the instances that the detail tools give.

use mokly_model::detail_usage_read::UsageRead;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::usage::ComponentInputOwner;
use mokly_model::wire_props::ComponentWireProps;
use serde::Serialize;

/// A registered component, with its title and its source file from the index.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct ComponentLine<'a> {
    pub(super) path: &'a str,
    pub(super) title: &'a str,
    pub(super) source_path: &'a str,
}

/// The component at `path` in `index`. A component that the index does not
/// list gives its path as its title and no source file.
pub(super) fn component<'a>(index: &'a CatalogueReadModel, path: &'a str) -> ComponentLine<'a> {
    let found = index
        .components
        .iter()
        .map(|component| &component.fields().entry)
        .find(|entry| entry.path == path);
    ComponentLine {
        path,
        title: found.map_or(path, |entry| entry.title.as_str()),
        source_path: found.map_or("", |entry| entry.details.source_path.as_str()),
    }
}

/// One used instance of a view.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct InstanceLine<'a> {
    pub(super) key: &'a str,
    pub(super) id: &'a str,
    pub(super) component: &'a str,
    pub(super) owner: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) slot: Option<&'a str>,
    pub(super) props: &'a ComponentWireProps,
}

/// The instances of a view: `pending`, `unavailable`, or the list.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(untagged)]
pub(super) enum Instances<'a> {
    /// The view waits for its first render, or serve has no usage of it.
    State(&'static str),
    /// The used instances, in the order of the usage records.
    Listed(Vec<InstanceLine<'a>>),
}

/// The instances of a view's usage.
pub(super) fn instances<'a>(usage: &UsageRead<'a>) -> Instances<'a> {
    let UsageRead::Ready {
        instances, slots, ..
    } = usage
    else {
        return Instances::State(match usage {
            UsageRead::Pending => "pending",
            _ => "unavailable",
        });
    };
    let lines = instances
        .iter()
        .map(|instance| {
            let record = instance.record;
            InstanceLine {
                key: &record.key,
                id: &record.id,
                component: &record.component_id,
                owner: match &record.owner {
                    ComponentInputOwner::Entry => None,
                    ComponentInputOwner::Instance { instance_key } => Some(instance_key),
                },
                slot: record.slot_key.as_deref().and_then(|key| {
                    slots
                        .iter()
                        .find(|slot| slot.key == key)
                        .map(|slot| slot.name.as_str())
                }),
                props: &record.props,
            }
        })
        .collect();
    Instances::Listed(lines)
}
