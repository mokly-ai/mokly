//! Render catalogue HTML and locate authored offsets in saved variant slots.

use mokly_model::catalogue::{ModelEntry, SourceLocation};
use mokly_model::data::Props;
use mokly_model::prop_schema::PropSchema;
use mokly_template::engine::Engine;
use mokly_template::html_layout::{CompileHtml, HtmlLayout};

pub use mokly_template::error::TemplateError;
pub use mokly_template::rendered::{HandleTable, HandleValue, RenderedBody};

use crate::html_input::HtmlShape;
use crate::locations::html_at;
use crate::preparation::PreparedCatalogue;
use crate::template_compile::{ignored_template_values, layout};
use crate::template_parse_key::{ParseKey, ParseMode};
use crate::template_types::{SavedSlot, Template};
use crate::yaml_scalar;

/// Supply the same parser and element registry that composition uses.
pub(crate) fn compile_html<'a>(
    template: &Template,
    registered: &'a dyn Fn(&str) -> bool,
) -> CompileHtml<'a> {
    CompileHtml {
        registered,
        layout: if template.page {
            document_layout
        } else {
            fragment_layout
        },
    }
}

pub(crate) fn fragment_layout(text: &str) -> HtmlLayout {
    layout(text, HtmlShape::Fragment)
}

fn document_layout(text: &str) -> HtmlLayout {
    layout(text, HtmlShape::Document)
}

impl Template {
    /// Identify a rendered tree, its authenticated handle sites, and its authored positions.
    pub fn parse_key(&self, body: &RenderedBody) -> [u8; 32] {
        let mode = if self.page {
            ParseMode::Document
        } else {
            ParseMode::Fragment
        };
        let mut key = ParseKey::new(mode, &self.source_path, body);
        key.text(&self.source);
        key.number(self.body_offset);
        key.finish()
    }
}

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
            engine.compile_for_discovery(
                name,
                &template.body,
                schema,
                compile_html(template, &|name| self.elements.contains_key(name)),
                |view, _| ignored_template_values(template, view, false),
            )?;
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
            engine.compile_with_html(
                &name,
                &slot.body,
                schema,
                CompileHtml {
                    registered: &|name| self.elements.contains_key(name),
                    layout: fragment_layout,
                },
            )?;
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
        self.saved_slot_scalar(variant, name)
            .and_then(|(source, origin)| {
                let authored = yaml_scalar::source_offset(source, origin, &slot.body, offset)?;
                Some(html_at(&slot.source.path, source, authored))
            })
            .unwrap_or_else(|| slot.source.clone())
    }

    /// Identify a rendered slot tree with the inputs that locate it in its YAML source.
    pub fn saved_slot_parse_key(
        &self,
        variant: &ModelEntry,
        name: &str,
        slot: &SavedSlot,
        body: &RenderedBody,
    ) -> [u8; 32] {
        let slot_name = slot.template_name(&variant.metadata.path, name);
        let mut key = ParseKey::new(ParseMode::SavedSlot, &slot_name, body);
        key.text(&slot.body);
        let scalar = self.saved_slot_scalar(variant, name);
        key.flag(scalar.is_some());
        if let Some((source, (line, column))) = scalar {
            key.text(source);
            key.number(line);
            key.number(column);
        }
        key.location(&slot.source);
        key.finish()
    }

    fn saved_slot_scalar(
        &self,
        variant: &ModelEntry,
        name: &str,
    ) -> Option<(&str, (usize, usize))> {
        let origins = self.inventory.slot_origins.get(&variant.metadata.path)?;
        let parent = self
            .templates
            .get(variant.metadata.variant_of.as_deref()?)?;
        Some((&parent.source, *origins.get(name)?))
    }
}
