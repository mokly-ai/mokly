//! The environment for a catalogue's compiled HTML bodies.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt;
use std::ops::Range;
use std::sync::Arc;

use minijinja::machinery::parse;
use minijinja::{Environment, ErrorKind};
use mokly_model::data::Props;
use mokly_model::material::digest;
use mokly_model::prop_schema::PropSchema;

use crate::analysis::{Analysis, NameUse, collect, value_paths};
use crate::context::context;
use crate::error::TemplateError;
use crate::handle_writer::HandleWriter;
use crate::lexer::{Lexed, scan};
use crate::lowering::lower;
use crate::rendered::{OutputSpan, RenderedBody};
use crate::settings::environment;
use crate::source_map::SourceMap;

struct Body {
    analysis: Analysis,
    map: SourceMap,
    private_name: Option<Arc<str>>,
    handle_key: Option<String>,
    non_boolean_paths: Arc<BTreeSet<usize>>,
    schema: PropSchema,
}

/// Compile bodies by source identity and render them with their props.
pub struct Engine {
    environment: Environment<'static>,
    bodies: BTreeMap<String, Body>,
}

impl fmt::Debug for Engine {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Engine")
            .field("names", &self.bodies.keys())
            .finish()
    }
}

impl Default for Engine {
    fn default() -> Self {
        Self::new()
    }
}

impl Engine {
    /// Create an empty template environment.
    pub fn new() -> Self {
        Self {
            environment: environment(),
            bodies: BTreeMap::new(),
        }
    }

    /// Compile a body and return its discovery evidence.
    pub fn compile(
        &mut self,
        name: &str,
        source: &str,
        schema: &PropSchema,
    ) -> Result<&Analysis, TemplateError> {
        let lexed = scan(source, name, self.environment.syntax())?;
        Ok(self.compile_lexed(name, source, schema, lexed, true)?)
    }

    /// Compile for catalogue discovery, with all prop checks available in the analysis.
    ///
    /// `ignored_values` receives a tokenization view and, when lexing succeeds, the
    /// blanked source. It returns the byte ranges of any HTML attribute values that the
    /// compiler must leave unevaluated. The caller must check the analysis for prop failures
    /// before rendering the body.
    pub fn compile_for_discovery(
        &mut self,
        name: &str,
        source: &str,
        schema: &PropSchema,
        ignored_values: impl FnOnce(&str, Option<&str>) -> Vec<Range<usize>>,
    ) -> Result<&Analysis, TemplateError> {
        let lexed = scan(source, name, self.environment.syntax());
        let markup = lexed.as_ref().ok().map(Lexed::markup_view);
        let blanked = lexed.as_ref().ok().map(|lexed| lexed.blanked.as_str());
        let ignored = ignored_values(markup.as_deref().unwrap_or(source), blanked);
        if ignored.is_empty() {
            return Ok(self.compile_lexed(name, source, schema, lexed?, false)?);
        }

        let mut masked = source.to_owned();
        for range in ignored {
            if let Some(value) = source.get(range.clone()) {
                let replacement: String = value
                    .bytes()
                    .map(|byte| {
                        if matches!(byte, b'\r' | b'\n') {
                            char::from(byte)
                        } else {
                            'x'
                        }
                    })
                    .collect();
                masked.replace_range(range, &replacement);
            }
        }
        let masked_lexed = scan(&masked, name, self.environment.syntax())?;
        let analysis = self.compile_lexed(name, &masked, schema, masked_lexed, false)?;
        if let Ok(lexed) = lexed {
            analysis.expression_tags = lexed.expression_tags().collect();
            analysis.blanked_source = lexed.blanked;
        }
        Ok(analysis)
    }

    fn compile_lexed(
        &mut self,
        name: &str,
        source: &str,
        schema: &PropSchema,
        lexed: Lexed<'_>,
        reject_props: bool,
    ) -> Result<&mut Analysis, TemplateError> {
        let syntax = self.environment.syntax();
        if !lexed.forbidden.is_empty() {
            return Err(TemplateError::Forbidden {
                name: name.to_owned(),
                constructs: lexed.forbidden,
            });
        }
        let lowered = lower(source, &lexed, schema, reject_props)?;
        let mut free_names = {
            let ast = match parse(&lowered.text, name, syntax.clone()) {
                Ok(ast) => ast,
                Err(source) => {
                    if source
                        .range()
                        .is_none_or(|range| range.end >= lowered.text.len())
                        && let Some(opener) = lexed.unclosed_block()
                    {
                        return Err(TemplateError::Syntax {
                            offset: Some(opener),
                            source,
                        });
                    }
                    return Err(TemplateError::syntax(source, &lowered.map));
                }
            };
            collect(&ast, &lowered.map, lowered.private_name.as_deref())
        };
        let non_boolean_paths = value_paths(&free_names, schema, reject_props)?;
        let mut read_props = BTreeSet::new();
        for name in &mut free_names {
            let Some(root) = name.path.first() else {
                continue;
            };
            if schema
                .properties
                .as_ref()
                .is_some_and(|props| props.contains_key(root))
            {
                read_props.insert(root.clone());
            } else if matches!(name.usage, NameUse::Expression | NameUse::Print)
                && self.has_global(root)
            {
                name.usage = NameUse::Global;
            }
        }
        let expression_tags = lexed.expression_tags().collect();
        let analysis = Analysis {
            blanked_source: lexed.blanked,
            free_names,
            read_props,
            invalid_conditions: lowered.invalid_conditions,
            expression_tags,
        };
        if let Err(error) = self
            .environment
            .add_template_owned(name.to_owned(), lowered.text)
        {
            return Err(TemplateError::syntax(error, &lowered.map));
        }
        let body = self
            .bodies
            .entry(name.to_owned())
            .insert_entry(Body {
                analysis,
                map: lowered.map,
                private_name: lowered.private_name,
                handle_key: lowered.has_value_paths.then(|| digest(source.as_bytes())),
                non_boolean_paths: Arc::new(non_boolean_paths),
                schema: schema.clone(),
            })
            .into_mut();
        Ok(&mut body.analysis)
    }

    /// Get the discovery evidence for a compiled body.
    pub fn analysis(&self, name: &str) -> Option<&Analysis> {
        self.bodies.get(name).map(|body| &body.analysis)
    }

    /// Determine whether MiniJinja supplies this name as a global.
    pub fn has_global(&self, name: &str) -> bool {
        self.environment.globals().any(|(global, _)| global == name)
    }

    /// Render a compiled body with its validated prop values.
    pub fn render(&self, name: &str, props: &Props) -> Result<RenderedBody, TemplateError> {
        let body = self.bodies.get(name).ok_or_else(|| TemplateError::Render {
            offset: None,
            source: minijinja::Error::new(ErrorKind::TemplateNotFound, name.to_owned()),
        })?;
        let template = match self.environment.get_template(name) {
            Ok(template) => template,
            Err(error) => return Err(TemplateError::render(error, &body.map)),
        };
        let private = body.private_name.as_ref();
        let handles = private
            .zip(body.handle_key.as_deref())
            .map(|(private, key)| {
                Arc::new(HandleWriter::new(
                    private,
                    key,
                    props,
                    &body.non_boolean_paths,
                ))
            });
        let context = context(props, &body.schema, private, handles.as_ref());
        let (mut text, rendered_spans) = match template.render_with_spans(context) {
            Ok(rendered) => rendered,
            Err(error) => return Err(TemplateError::render(error, &body.map)),
        };
        let mut spans = Vec::with_capacity(rendered_spans.len());
        for span in &rendered_spans {
            OutputSpan::append_minijinja(&mut spans, span, &body.map);
        }
        let handles = handles.map_or_else(Default::default, |handles| handles.finish(&mut text));
        Ok(RenderedBody {
            text,
            spans,
            handles,
        })
    }
}
