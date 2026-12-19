//! Validate HTML templates, literal links, and markup placement across template blocks.

use std::collections::{BTreeMap, BTreeSet};
use std::iter::Peekable;
use std::mem;
use std::sync::Arc;
use std::vec::IntoIter;

use mokly_model::catalogue::EntryContent;
use mokly_model::prop_schema::PropSchema;
use mokly_template::engine::Engine;

use crate::diagnostic::Issue;
use crate::preparation::PreparedCatalogue;
use crate::prepare_sources::SlotOrigins;
use crate::template_role::TemplateRole;
use crate::template_types::Template;
use crate::{links, registry, templates};

pub(crate) fn validate(
    prepared: &mut PreparedCatalogue,
    failed: &BTreeSet<String>,
    markdown_targets: &BTreeMap<String, Vec<links::MarkdownTarget>>,
    slot_origins: &SlotOrigins,
) -> Vec<Issue> {
    let mut issues = Vec::new();
    let mut edges = BTreeMap::new();
    let mut engine = Engine::new();
    for entry in &prepared.model.entries {
        if failed.contains(&entry.metadata.path) {
            continue;
        }
        if entry.metadata.variant_of.is_some() {
            continue;
        }
        let parent = &entry.metadata.path;
        if let Some(template) = prepared.templates.get(parent) {
            let empty = PropSchema::default();
            let (schema, slots) = match &entry.content {
                EntryContent::Screen { visual, .. } => (&visual.prop_schema, None),
                EntryContent::Component { visual, slots, .. } => {
                    (&visual.prop_schema, Some(slots.as_slice()))
                }
                _ => (&empty, None),
            };
            let role = TemplateRole::EntryBody {
                path: parent,
                slots,
            };
            let result = templates::validate(
                &mut engine,
                &template.source_path,
                template,
                schema,
                role,
                &prepared.elements,
                failed,
            );
            let components = result.components;
            issues.extend(result.issues);
            prepared.warnings.extend(result.warnings);
            issues.extend(links::html(
                template,
                engine.analysis(&template.source_path),
                role,
                entry,
                &prepared.model.entries,
                &prepared.elements,
            ));
            if let EntryContent::Component { .. } = &entry.content {
                for variant in prepared
                    .model
                    .entries
                    .iter()
                    .filter(|variant| variant.metadata.variant_of.as_deref() == Some(parent))
                {
                    let EntryContent::Component { visual, slots, .. } = &variant.content else {
                        continue;
                    };
                    for (name, saved) in prepared
                        .slot_fragments
                        .get(&variant.metadata.path)
                        .into_iter()
                        .flat_map(|fragments| fragments.iter())
                    {
                        let slot_template = Template {
                            source_path: variant.metadata.source.path.clone(),
                            source: saved.body.clone(),
                            body: saved.body.clone(),
                            body_offset: 0,
                            page: false,
                        };
                        let template_name = saved.template_name(&variant.metadata.path, name);
                        let role = TemplateRole::SavedSlot {
                            parent,
                            slots: slots.as_slice(),
                            source: &saved.source,
                            authored: &template.source,
                            scalar: slot_origins
                                .get(&variant.metadata.path)
                                .and_then(|slots| slots.get(name))
                                .copied(),
                        };
                        let result = templates::validate(
                            &mut engine,
                            &template_name,
                            &slot_template,
                            &visual.prop_schema,
                            role,
                            &prepared.elements,
                            failed,
                        );
                        issues.extend(result.issues);
                        prepared.warnings.extend(result.warnings);
                        issues.extend(links::html(
                            &slot_template,
                            engine.analysis(&template_name),
                            role,
                            variant,
                            &prepared.model.entries,
                            &prepared.elements,
                        ));
                        tracing::debug!(slot = name, path = %variant.metadata.path, "validated saved variant slot");
                    }
                }
                edges.insert(entry.metadata.path.clone(), components);
            }
        }
        if let Some(targets) = markdown_targets.get(&entry.metadata.source.path) {
            issues.extend(links::markdown_issues(
                targets,
                entry,
                &prepared.model.entries,
            ));
        }
    }
    issues.extend(registry::cycles(&edges, &prepared.model.entries));
    prepared.inventory.template_engine = Some(Arc::new(engine));
    issues
}

enum Boundary {
    Choice,
    Arm { last: bool },
    EndChoice,
    Capture,
    EndCapture,
}

impl Boundary {
    fn statement(header: &str) -> Option<Self> {
        let header =
            header.trim_start_matches(|c: char| c.is_ascii_whitespace() || c == '-' || c == '+');
        let end = header.find(|c: char| !c.is_ascii_alphanumeric() && c != '_');
        let (name, rest) = header.split_at(end.unwrap_or(header.len()));
        let target = rest.split_once('|').map_or(rest, |(target, _)| target);
        match name {
            "if" | "for" => Some(Self::Choice),
            "elif" => Some(Self::Arm { last: false }),
            "else" => Some(Self::Arm { last: true }),
            "endif" | "endfor" => Some(Self::EndChoice),
            "set" if !target.contains('=') => Some(Self::Capture),
            "macro" | "call" | "filter" => Some(Self::Capture),
            "endset" | "endmacro" | "endcall" | "endfilter" => Some(Self::EndCapture),
            _ => None,
        }
    }
}

/// Read statement boundaries from the lexer's markup view. Print tags have
/// inert fill bytes, and raw markup retains its authored delimiters.
fn boundaries(source: &str, markup: &str) -> Vec<(usize, Boundary)> {
    let mut events = Vec::new();
    let mut cursor = 0;
    while let Some(next) = source[cursor..].find('{') {
        let start = cursor + next;
        cursor = start + 1;
        if markup.as_bytes().get(start..start + 2) != Some(b"  ") {
            continue;
        }
        let tag = &source[cursor..];
        if let Some(comment) = tag.strip_prefix('#') {
            let Some(end) = comment.find("#}") else { break };
            cursor += end + 3;
        } else if let Some(statement) = tag.strip_prefix('%') {
            let Some(end) = statement_end(statement) else {
                break;
            };
            if let Some(event) = Boundary::statement(&statement[..end]) {
                events.push((start, event));
            }
            cursor += end + 3;
        }
    }
    events
}

fn statement_end(statement: &str) -> Option<usize> {
    let mut quote = None;
    let mut bytes = statement.bytes().enumerate();
    while let Some((offset, byte)) = bytes.next() {
        match quote {
            Some(end) if byte == end => quote = None,
            Some(_) if byte == b'\\' => {
                bytes.next();
            }
            None if matches!(byte, b'\'' | b'"') => quote = Some(byte),
            None if byte == b'%' && statement.as_bytes().get(offset + 1) == Some(&b'}') => {
                return Some(offset);
            }
            _ => {}
        }
    }
    None
}

#[derive(Default)]
struct Arms {
    incoming: Vec<String>,
    shared: Option<Vec<String>>,
    differs: bool,
    has_else: bool,
}

impl Arms {
    fn join(&mut self, mut arm: Vec<String>) {
        if let Some(shared) = &self.shared {
            let common = arm.iter().zip(shared).take_while(|(a, b)| a == b).count();
            self.differs |= common != arm.len() || common != shared.len();
            arm.truncate(common);
        }
        self.shared = Some(arm);
    }
}

enum Block {
    Choice(Arms),
    Capture(Vec<String>),
}

/// Keep the parent candidates for the template blocks that affect markup placement.
pub(crate) struct ParentBranches {
    boundaries: Peekable<IntoIter<(usize, Boundary)>>,
    blocks: Vec<Block>,
}

impl ParentBranches {
    /// Find the block boundaries that the HTML checker will pass in source order.
    pub(crate) fn new(source: &str, markup: &str) -> Self {
        Self {
            boundaries: boundaries(source, markup).into_iter().peekable(),
            blocks: Vec::new(),
        }
    }

    /// Whether another boundary occurs at or before this offset.
    pub(crate) fn pending_through(&mut self, offset: usize) -> bool {
        matches!(self.boundaries.peek(), Some((start, _)) if *start <= offset)
    }

    /// Apply the boundaries before the next markup and report whether an arm or block changed.
    pub(crate) fn advance(&mut self, offset: usize, parents: &mut Vec<String>) -> bool {
        let changed = self.pending_through(offset);
        while let Some((_, boundary)) = self.boundaries.next_if(|(start, _)| *start <= offset) {
            match (boundary, self.blocks.last_mut()) {
                (Boundary::Choice, _) => self.blocks.push(Block::Choice(Arms {
                    incoming: parents.clone(),
                    ..Arms::default()
                })),
                (Boundary::Arm { last }, Some(Block::Choice(arms))) => {
                    let finished = mem::replace(parents, arms.incoming.clone());
                    arms.join(finished);
                    arms.has_else = last;
                }
                (Boundary::EndChoice, Some(Block::Choice(arms))) => {
                    if !arms.has_else {
                        let empty_arm = mem::take(&mut arms.incoming);
                        arms.join(empty_arm);
                    }
                    arms.join(mem::take(parents));
                    *parents = arms.shared.take().unwrap_or_default();
                    if arms.differs {
                        parents.push(String::new());
                    }
                    self.blocks.pop();
                }
                (Boundary::Capture, _) => {
                    let outside = mem::replace(parents, vec![String::new()]);
                    self.blocks.push(Block::Capture(outside));
                }
                (Boundary::EndCapture, Some(Block::Capture(outside))) => {
                    *parents = mem::take(outside);
                    self.blocks.pop();
                }
                _ => {}
            }
        }
        changed
    }
}
