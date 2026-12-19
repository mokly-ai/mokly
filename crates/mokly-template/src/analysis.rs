//! Free references in a compiled body.

use std::borrow::Cow;
use std::cell::OnceCell;
use std::collections::{BTreeMap, BTreeSet};
use std::ops::Range;

use minijinja::Environment;
use minijinja::machinery::ast::{Expr, Macro, Stmt};

use crate::lexer::markup_view;
use crate::settings::environment;
use crate::source_map::SourceMap;
pub(crate) use crate::value_path::value_paths;

/// How a template uses a free name.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NameUse {
    /// A read inside a template expression.
    Expression,
    /// A read of a template global that no prop shadows.
    Global,
    /// A print expression consisting of this path alone.
    Print,
    /// A value path passed to a component attribute.
    ComponentValue,
    /// A value path that controls an element's visibility.
    Condition,
    /// A value path on a component attribute whose name the template builds.
    ComputedAttributeValue,
    /// A read that can reach a local value on some paths.
    PossiblyBound(&'static NameUse),
}

impl NameUse {
    fn possibly_bound(self) -> Self {
        match self {
            Self::Expression => Self::PossiblyBound(&Self::Expression),
            Self::Print => Self::PossiblyBound(&Self::Print),
            Self::ComponentValue => Self::PossiblyBound(&Self::ComponentValue),
            Self::Condition => Self::PossiblyBound(&Self::Condition),
            Self::ComputedAttributeValue => Self::PossiblyBound(&Self::ComputedAttributeValue),
            Self::Global | Self::PossiblyBound(_) => self,
        }
    }
}

/// A free reference at one site in the authored body.
#[derive(Debug, PartialEq, Eq)]
pub struct FreeName {
    /// The root name followed by its statically known property keys.
    pub path: Vec<String>,
    /// Byte range in the authored body.
    pub source: Range<usize>,
    /// Start of the authored template tag or value-path attribute.
    pub site: usize,
    /// The use that determines the discovery checks for this name.
    pub usage: NameUse,
}

/// A literal `mokly-if` attribute that does not contain a value path.
#[derive(Debug, PartialEq, Eq)]
pub struct InvalidCondition {
    /// Start of the authored attribute.
    pub offset: usize,
    /// The decoded attribute value.
    pub value: String,
}

/// Evidence for catalogue discovery checks.
#[derive(Debug, Default)]
pub struct Analysis {
    /// Authored source with template tags and comments blanked in place.
    pub blanked_source: String,
    /// One record for each free reference, in authored source order.
    pub free_names: Vec<FreeName>,
    /// Declared top-level props used by the template expressions.
    pub read_props: BTreeSet<String>,
    /// Conditions whose attribute values do not have the value-path form.
    pub invalid_conditions: Vec<InvalidCondition>,
    /// Registered literal tags in markup, including arms with another HTML text mode.
    pub component_names: BTreeSet<String>,
    pub(crate) expression_tags: Vec<Range<usize>>,
}

impl Analysis {
    /// Blanked source with each print tag filled with inert bytes for HTML tokenization.
    ///
    /// The fill keeps an unquoted print in its original HTML token. Consumers compare
    /// the token's range with `blanked_source` to identify the fill.
    pub fn markup_view(&self) -> Cow<'_, str> {
        markup_view(&self.blanked_source, self.expression_tags.iter().cloned())
    }
}

pub(crate) fn collect(ast: &Stmt<'_>, map: &SourceMap, private: Option<&str>) -> Vec<FreeName> {
    let mut walker = Walker {
        free_names: Vec::new(),
        scopes: vec![Scope::default()],
        map,
        private,
        globals: OnceCell::new(),
    };
    walker.statement(ast);
    let mut free_names = walker.free_names;
    free_names.sort_by_key(|name| name.source.start);
    free_names
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Binding {
    Possible,
    Definite,
}

#[derive(Default)]
pub(crate) struct Scope<'source> {
    bindings: BTreeMap<&'source str, Binding>,
}

impl<'source> Scope<'source> {
    /// A definite local binding prevents the read from reaching the props.
    pub(crate) fn contains(&self, name: &str) -> bool {
        self.bindings.get(name) == Some(&Binding::Definite)
    }

    fn bind(&mut self, name: &'source str, binding: Binding) {
        let current = self.bindings.entry(name).or_insert(binding);
        if binding == Binding::Definite {
            *current = binding;
        }
    }
}

pub(crate) struct Walker<'source, 'map> {
    pub(crate) free_names: Vec<FreeName>,
    pub(crate) scopes: Vec<Scope<'source>>,
    pub(crate) map: &'map SourceMap,
    pub(crate) private: Option<&'map str>,
    globals: OnceCell<Environment<'static>>,
}

impl<'source> Walker<'source, '_> {
    fn statement(&mut self, statement: &Stmt<'source>) {
        match statement {
            Stmt::Template(stmt) => self.statements(&stmt.children),
            Stmt::EmitExpr(stmt) => self.record(|walker| walker.print(&stmt.expr)),
            Stmt::ForLoop(stmt) => {
                self.read(&stmt.iter);
                self.scoped(|walker| {
                    walker.assignment(&stmt.target);
                    if let Some(filter) = &stmt.filter_expr {
                        walker.read(filter);
                    }
                    walker.bind("loop");
                    walker.statements(&stmt.body);
                });
                self.branches(&[], &stmt.else_body);
            }
            Stmt::IfCond(stmt) => {
                self.read(&stmt.expr);
                self.branches(&stmt.true_body, &stmt.false_body);
            }
            Stmt::WithBlock(stmt) => {
                self.scoped(|walker| {
                    for (target, value) in &stmt.assignments {
                        walker.read(value);
                        walker.assignment(target);
                    }
                    walker.statements(&stmt.body);
                });
            }
            Stmt::Set(stmt) => {
                self.read(&stmt.expr);
                self.assignment(&stmt.target);
            }
            Stmt::SetBlock(stmt) => {
                self.statements(&stmt.body);
                if let Some(filter) = &stmt.filter {
                    self.read(filter);
                }
                self.assignment(&stmt.target);
            }
            Stmt::AutoEscape(stmt) => {
                self.read(&stmt.enabled);
                self.statements(&stmt.body);
            }
            Stmt::FilterBlock(stmt) => {
                self.statements(&stmt.body);
                self.read(&stmt.filter);
            }
            Stmt::Macro(stmt) => {
                self.bind(stmt.name);
                self.macro_body(stmt);
            }
            Stmt::CallBlock(stmt) => {
                self.record(|walker| walker.call(&stmt.call));
                self.macro_body(&stmt.macro_decl);
            }
            Stmt::Do(stmt) => self.record(|walker| walker.call(&stmt.call)),
            Stmt::EmitRaw(_) | Stmt::Continue(_) | Stmt::Break(_) => {}
        }
    }

    fn statements(&mut self, statements: &[Stmt<'source>]) {
        for statement in statements {
            self.statement(statement);
        }
    }

    fn macro_body(&mut self, stmt: &Macro<'source>) {
        self.scoped(|walker| {
            walker.bind("caller");
            let mut defaults = stmt.defaults.iter().rev();
            for arg in stmt.args.iter().rev() {
                if let Some(value) = defaults.next() {
                    walker.read(value);
                }
                walker.assignment(arg);
            }
            walker.statements(&stmt.body);
        });
    }

    fn assignment(&mut self, target: &Expr<'source>) {
        match target {
            Expr::Var(var) => self.bind(var.id),
            Expr::List(list) => {
                for item in &list.items {
                    self.assignment(item);
                }
            }
            Expr::Tuple(tuple) => {
                for item in &tuple.items {
                    self.assignment(item);
                }
            }
            Expr::GetAttr(attr) => self.read(&attr.expr),
            _ => {}
        }
    }

    fn scoped(&mut self, visit: impl FnOnce(&mut Self)) -> Scope<'source> {
        self.scopes.push(Scope::default());
        visit(self);
        self.scopes.pop().unwrap_or_default()
    }

    fn branches(&mut self, yes: &[Stmt<'source>], no: &[Stmt<'source>]) {
        let yes = self.scoped(|walker| walker.statements(yes));
        let no = self.scoped(|walker| walker.statements(no));
        if let Some(scope) = self.scopes.last_mut() {
            for &name in yes.bindings.keys().chain(no.bindings.keys()) {
                let binding = if yes.contains(name) && no.contains(name) {
                    Binding::Definite
                } else {
                    Binding::Possible
                };
                scope.bind(name, binding);
            }
        }
    }

    fn bind(&mut self, name: &'source str) {
        if let Some(scope) = self.scopes.last_mut() {
            scope.bind(name, Binding::Definite);
        }
    }

    fn read(&mut self, expr: &Expr<'source>) {
        self.record(|walker| walker.expression(expr));
    }

    /// Keep normal checks for reads that can fall back to an engine global.
    fn record(&mut self, visit: impl FnOnce(&mut Self)) {
        let first = self.free_names.len();
        visit(self);
        for name in &mut self.free_names[first..] {
            if let Some(root) = name.path.first()
                && self
                    .scopes
                    .iter()
                    .any(|scope| scope.bindings.get(root.as_str()) == Some(&Binding::Possible))
                && !self
                    .globals
                    .get_or_init(environment)
                    .globals()
                    .any(|(name, _)| name == root)
            {
                name.usage = name.usage.possibly_bound();
            }
        }
    }
}
