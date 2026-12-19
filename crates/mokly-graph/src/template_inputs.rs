//! Render the authored inputs whose props are known during document planning.

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::template_render::RenderedBody;
use mokly_catalogue::template_types::{SavedSlot, Template};
use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::data::Props;
use mokly_model::prop_schema::PropSchema;

pub(crate) fn entry_body(
    catalogue: &PreparedCatalogue,
    entry: &ModelEntry,
    template: &Template,
) -> Option<RenderedBody> {
    let result = match &entry.content {
        EntryContent::Screen { visual, .. } | EntryContent::Component { visual, .. } => {
            catalogue.render_template(template, &visual.prop_schema, &visual.props)
        }
        _ => catalogue.render_template(template, &PropSchema::default(), &Props::new()),
    };
    result.ok()
}

pub(crate) fn saved_slot(
    catalogue: &PreparedCatalogue,
    entry: &ModelEntry,
    name: &str,
    slot: &SavedSlot,
) -> Option<RenderedBody> {
    let EntryContent::Component { visual, .. } = &entry.content else {
        return None;
    };
    catalogue
        .render_saved_slot(
            &entry.metadata.path,
            name,
            slot,
            &visual.prop_schema,
            &visual.props,
        )
        .ok()
}
