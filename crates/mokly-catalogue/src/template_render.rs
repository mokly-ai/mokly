//! Render catalogue HTML and locate authored offsets in saved variant slots.

use mokly_model::catalogue::{ModelEntry, SourceLocation};
use mokly_model::data::Props;
use mokly_model::prop_schema::PropSchema;
use mokly_template::engine::Engine;

pub use mokly_template::error::TemplateError;
pub use mokly_template::rendered::{HandleTable, HandleValue, RenderedBody};

use crate::locations::html_at;
use crate::preparation::PreparedCatalogue;
use crate::template_compile::ignored_template_values;
use crate::template_types::{SavedSlot, Template};
use crate::yaml_scalar;

impl PreparedCatalogue {
    /// Render an entry or instance body with its validated props.
    pub fn render_template(
        &self,
        template: &Template,
        schema: &PropSchema,
        props: &Props,
    ) -> Result<RenderedBody, TemplateError> {
        let name = &template.source_path;
        if let Some(engine) = self
            .template_engine()
            .filter(|engine| engine.analysis(name).is_some())
        {
            engine.render(name, props)
        } else {
            // A caller can construct PreparedCatalogue directly, without discovery.
            let mut engine = Engine::new();
            engine.compile_for_discovery(name, &template.body, schema, |markup, blanked| {
                ignored_template_values(template, markup, blanked, false)
            })?;
            engine.render(name, props)
        }
    }

    /// Render the saved slot of a component variant with the supplier's props.
    pub fn render_saved_slot(
        &self,
        variant: &str,
        name: &str,
        slot: &SavedSlot,
        schema: &PropSchema,
        props: &Props,
    ) -> Result<RenderedBody, TemplateError> {
        let name = slot.template_name(variant, name);
        if let Some(engine) = self
            .template_engine()
            .filter(|engine| engine.analysis(&name).is_some())
        {
            engine.render(&name, props)
        } else {
            let mut engine = Engine::new();
            engine.compile(&name, &slot.body, schema)?;
            engine.render(&name, props)
        }
    }

    /// Locate a decoded saved-slot offset in the variant's original YAML scalar.
    pub fn saved_slot_location(
        &self,
        variant: &ModelEntry,
        name: &str,
        slot: &SavedSlot,
        offset: usize,
    ) -> SourceLocation {
        let Some(location) = (|| {
            let origin = self
                .inventory
                .slot_origins
                .get(&variant.metadata.path)?
                .get(name)?;
            let parent = self
                .templates
                .get(variant.metadata.variant_of.as_deref()?)?;
            let authored = yaml_scalar::source_offset(&parent.source, *origin, &slot.body, offset)?;
            Some(html_at(&slot.source.path, &parent.source, authored))
        })() else {
            return slot.source.clone();
        };
        location
    }
}
