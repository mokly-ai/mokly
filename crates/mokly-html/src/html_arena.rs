//! Parser-owned arena supports HTML5 moves without reference cycles or recursive conversion.

use std::cell::{Cell, RefCell};
use std::collections::BTreeMap;

use html5ever::{QualName, local_name, ns};
use mokly_catalogue::template_render::RenderedBody;
use mokly_model::catalogue::SourceLocation;

use crate::parse_result::ParseRepair;
use crate::pipeline::locator::Locator;
use crate::tree::{Element, Node};

#[derive(Clone)]
pub(crate) struct Handle {
    pub(crate) index: usize,
    pub(crate) name: QualName,
}

pub(crate) struct Entry {
    pub(crate) node: Option<Node>,
    pub(crate) parent: Option<Handle>,
    pub(crate) children: Vec<Handle>,
    pub(crate) template: Option<Handle>,
    pub(crate) integration: bool,
}

pub(crate) struct Arena<'a> {
    pub(crate) entries: RefCell<Vec<Entry>>,
    active_source: RefCell<Option<ActiveSource>>,
    authored: bool,
    locator: Option<Locator>,
    pub(crate) rendered: Option<RenderedSource<'a>>,
    repair_starts: Option<&'a BTreeMap<usize, &'a Element>>,
    pub(crate) repairs: Option<&'a RefCell<Vec<ParseRepair>>>,
    pub(crate) token_offset: Cell<usize>,
}

#[derive(Clone, Copy)]
pub(crate) struct RenderedSource<'a> {
    pub(crate) body: &'a RenderedBody,
    pub(crate) locate: &'a dyn Fn(usize) -> SourceLocation,
    pub(crate) name: &'a str,
}

impl RenderedSource<'_> {
    pub(crate) fn location(&self, output: usize) -> SourceLocation {
        let text = &self.body.text;
        let output = text.floor_char_boundary(output.min(text.len()));
        let offset = if output == text.len() {
            self.body.spans.last().map(|span| {
                if span.is_raw() {
                    span.source.end
                } else {
                    span.source.start
                }
            })
        } else {
            self.body.source_offset(output)
        };
        (self.locate)(offset.unwrap_or(0))
    }
}

struct ActiveSource {
    name: String,
    offset: usize,
    candidate: Option<Handle>,
}

impl Default for Arena<'_> {
    fn default() -> Self {
        Self {
            entries: RefCell::new(vec![Entry::new(None)]),
            active_source: RefCell::default(),
            authored: false,
            locator: None,
            rendered: None,
            repair_starts: None,
            repairs: None,
            token_offset: Cell::default(),
        }
    }
}

impl Entry {
    fn new(node: Option<Node>) -> Self {
        Self {
            node,
            parent: None,
            children: Vec::new(),
            template: None,
            integration: false,
        }
    }
}

impl Handle {
    pub(crate) fn anonymous(index: usize) -> Self {
        Self {
            index,
            name: QualName::new(None, ns!(html), local_name!("")),
        }
    }
}

impl<'a> Arena<'a> {
    pub(crate) fn new(authored: bool) -> Self {
        Self {
            authored,
            ..Self::default()
        }
    }

    /// An authored arena that gives each start tag's element its source position.
    pub(crate) fn located(locator: Locator) -> Self {
        Self {
            authored: true,
            locator: Some(locator),
            ..Self::default()
        }
    }

    pub(crate) fn rendered(
        source: RenderedSource<'a>,
        repairs: &'a RefCell<Vec<ParseRepair>>,
    ) -> Self {
        Self {
            authored: true,
            rendered: Some(source),
            repairs: Some(repairs),
            ..Self::default()
        }
    }

    /// A repair arena that pairs each recognized start tag with the element that wrote it.
    pub(crate) fn repairing(starts: &'a BTreeMap<usize, &'a Element>) -> Self {
        Self {
            authored: true,
            repair_starts: Some(starts),
            ..Self::default()
        }
    }

    pub(crate) fn repaired_element(&self, offset: usize) -> Option<&Element> {
        self.repair_starts?.get(&offset).copied()
    }

    /// Start recording the elements that one start tag creates.
    pub(crate) fn start_tag(&self, name: &[u8], offset: usize) {
        if self.rendered.is_none()
            && self.locator.is_none()
            && self.repaired_element(offset).is_none()
        {
            return;
        }
        self.active_source.replace(Some(ActiveSource {
            name: String::from_utf8_lossy(name).into_owned(),
            offset,
            candidate: None,
        }));
    }

    pub(crate) fn filters_authored_attributes(&self) -> bool {
        self.authored
    }

    pub(crate) fn finish_active_source(&self) {
        let Some(active) = self.active_source.borrow_mut().take() else {
            return;
        };
        let Some(handle) = active.candidate else {
            return;
        };
        let mut entries = self.entries.borrow_mut();
        let Some(Node::Element(element)) = &mut entries[handle.index].node else {
            return;
        };
        if let Some(rendered) = &self.rendered {
            element.source = Some(rendered.location(active.offset));
            element.origin = Some(format!("{}:{}", rendered.name, active.offset));
        } else if let Some(locator) = &self.locator {
            let source = locator.locate(active.offset);
            element.origin = Some(format!("{}:{}:{}", source.path, source.line, source.column));
            element.source = Some(source);
        } else if let Some(original) = self.repaired_element(active.offset) {
            element.source.clone_from(&original.source);
            element.origin.clone_from(&original.origin);
        }
    }

    pub(crate) fn record_active_candidate(&self, handle: &Handle) {
        if let Some(active) = &mut *self.active_source.borrow_mut()
            && active.name.eq_ignore_ascii_case(handle.name.local.as_ref())
        {
            active.candidate = Some(handle.clone());
        }
    }

    pub(crate) fn create(&self, node: Option<Node>, name: Option<QualName>) -> Handle {
        let mut entries = self.entries.borrow_mut();
        let handle = Handle {
            index: entries.len(),
            name: name.unwrap_or_else(|| Handle::anonymous(0).name),
        };
        entries.push(Entry::new(node));
        handle
    }

    pub(crate) fn detach(entries: &mut [Entry], target: &Handle) {
        if let Some(parent) = entries[target.index].parent.take() {
            entries[parent.index]
                .children
                .retain(|child| child.index != target.index);
        }
    }

    pub(crate) fn insert(&self, parent: &Handle, before: Option<&Handle>, child: Handle) {
        let mut entries = self.entries.borrow_mut();
        Self::detach(&mut entries, &child);
        let index = before
            .and_then(|before| {
                entries[parent.index]
                    .children
                    .iter()
                    .position(|item| item.index == before.index)
            })
            .unwrap_or(entries[parent.index].children.len());
        if index > 0 {
            let previous = entries[parent.index].children[index - 1].index;
            if matches!(entries[previous].node, Some(Node::Text(_)))
                && matches!(entries[child.index].node, Some(Node::Text(_)))
                && let Some(Node::Text(ref text)) = entries[child.index].node.take()
                && let Some(Node::Text(previous)) = &mut entries[previous].node
            {
                previous.push_str(text);
                return;
            }
        }
        entries[child.index].parent = Some(parent.clone());
        entries[parent.index].children.insert(index, child);
    }

    pub(crate) fn output(self) -> Vec<Node> {
        let mut entries = self.entries.into_inner();
        let mut built: Vec<Option<Node>> = (0..entries.len()).map(|_| None).collect();
        let mut pending = vec![(0, false)];
        while let Some((index, visited)) = pending.pop() {
            let child_index = entries[index]
                .template
                .as_ref()
                .map_or(index, |template| template.index);
            if !visited {
                pending.push((index, true));
                pending.extend(
                    entries[child_index]
                        .children
                        .iter()
                        .rev()
                        .map(|child| (child.index, false)),
                );
                continue;
            }
            let children: Vec<_> = entries[child_index]
                .children
                .iter()
                .filter_map(|child| built[child.index].take())
                .collect();
            if index == 0 {
                return children;
            }
            let mut node = entries[index].node.take();
            if let Some(Node::Element(element)) = &mut node {
                element.children = children;
            }
            built[index] = node;
        }
        Vec::new()
    }
}
