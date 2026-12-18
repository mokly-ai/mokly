//! Free references in a compiled body.

use std::borrow::Cow;
use std::collections::BTreeSet;
use std::ops::Range;

use minijinja::machinery::ast::{Expr, Macro, Stmt};
use minijinja::{Error, ErrorKind};
use mokly_model::prop_schema::{JsonType, PropSchema, Types};

use crate::error::TemplateError;
use crate::lexer::markup_view;
use crate::source_map::SourceMap;
use crate::value_path::PathKind;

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

impl FreeName {
    /// Look up each segment in the preceding schema's declared properties.
    pub fn schema_at<'a>(&self, schema: &'a PropSchema) -> Option<&'a PropSchema> {
        let (root, rest) = self.path.split_first()?;
        let root = schema.properties.as_ref()?.get(root)?;
        rest.iter()
            .try_fold(root, |schema, key| schema.properties.as_ref()?.get(key))
    }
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
        scopes: vec![BTreeSet::new()],
        map,
        private,
    };
    walker.statement(ast);
    let mut free_names = walker.free_names;
    free_names.sort_by_key(|name| name.source.start);
    free_names
}

pub(crate) fn value_paths(
    free_names: &[FreeName],
    schema: &PropSchema,
    reject_props: bool,
) -> Result<BTreeSet<usize>, TemplateError> {
    let mut non_boolean_paths = BTreeSet::new();
    for name in free_names {
        match name.usage {
            NameUse::ComponentValue | NameUse::Condition | NameUse::ComputedAttributeValue => {
                match check_value_path(name, schema) {
                    Ok(false) if name.usage == NameUse::ComputedAttributeValue => {
                        non_boolean_paths.insert(name.site);
                    }
                    Err(error) if reject_props => return Err(error),
                    _ => {}
                }
            }
            _ => {}
        }
    }
    Ok(non_boolean_paths)
}

fn check_value_path(name: &FreeName, schema: &PropSchema) -> Result<bool, TemplateError> {
    let Some(prop) = name.schema_at(schema) else {
        return Err(TemplateError::Props {
            offset: Some(name.site),
            source: Error::new(
                ErrorKind::UndefinedError,
                format!("undeclared prop reference {}", name.path.join(".")),
            ),
        });
    };
    let boolean = matches!(prop.types, Some(Types::Single(JsonType::Boolean)));
    if name.usage == NameUse::Condition && !boolean {
        return Err(TemplateError::Props {
            offset: Some(name.site),
            source: Error::new(
                ErrorKind::NonPrimitive,
                "mokly-if prop path must have a boolean schema",
            ),
        });
    }
    Ok(boolean)
}

impl From<PathKind> for NameUse {
    fn from(kind: PathKind) -> Self {
        match kind {
            PathKind::Prop => Self::ComponentValue,
            PathKind::Condition => Self::Condition,
            PathKind::ComputedName => Self::ComputedAttributeValue,
        }
    }
}

pub(crate) struct Walker<'source, 'map> {
    pub(crate) free_names: Vec<FreeName>,
    pub(crate) scopes: Vec<BTreeSet<&'source str>>,
    pub(crate) map: &'map SourceMap,
    pub(crate) private: Option<&'map str>,
}

impl<'source> Walker<'source, '_> {
    fn statement(&mut self, statement: &Stmt<'source>) {
        match statement {
            Stmt::Template(stmt) => self.statements(&stmt.children),
            Stmt::EmitExpr(stmt) => self.print(&stmt.expr),
            Stmt::ForLoop(stmt) => {
                self.expression(&stmt.iter);
                self.scoped(|walker| {
                    walker.assignment(&stmt.target);
                    if let Some(filter) = &stmt.filter_expr {
                        walker.expression(filter);
                    }
                    walker.bind("loop");
                    walker.statements(&stmt.body);
                });
                self.scoped(|walker| walker.statements(&stmt.else_body));
            }
            Stmt::IfCond(stmt) => {
                self.expression(&stmt.expr);
                let yes = self.scoped(|walker| walker.statements(&stmt.true_body));
                let no = self.scoped(|walker| walker.statements(&stmt.false_body));
                for name in yes.intersection(&no) {
                    self.bind(name);
                }
            }
            Stmt::WithBlock(stmt) => {
                self.scoped(|walker| {
                    for (target, value) in &stmt.assignments {
                        walker.expression(value);
                        walker.assignment(target);
                    }
                    walker.statements(&stmt.body);
                });
            }
            Stmt::Set(stmt) => {
                self.expression(&stmt.expr);
                self.assignment(&stmt.target);
            }
            Stmt::SetBlock(stmt) => {
                self.statements(&stmt.body);
                if let Some(filter) = &stmt.filter {
                    self.expression(filter);
                }
                self.assignment(&stmt.target);
            }
            Stmt::AutoEscape(stmt) => {
                self.expression(&stmt.enabled);
                self.statements(&stmt.body);
            }
            Stmt::FilterBlock(stmt) => {
                self.statements(&stmt.body);
                self.expression(&stmt.filter);
            }
            Stmt::Macro(stmt) => {
                self.bind(stmt.name);
                self.macro_body(stmt);
            }
            Stmt::CallBlock(stmt) => {
                self.call(&stmt.call);
                self.macro_body(&stmt.macro_decl);
            }
            Stmt::Do(stmt) => self.call(&stmt.call),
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
                    walker.expression(value);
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
            Expr::GetAttr(attr) => self.expression(&attr.expr),
            _ => {}
        }
    }

    fn scoped(&mut self, visit: impl FnOnce(&mut Self)) -> BTreeSet<&'source str> {
        self.scopes.push(BTreeSet::new());
        visit(self);
        self.scopes.pop().unwrap_or_default()
    }

    fn bind(&mut self, name: &'source str) {
        if let Some(scope) = self.scopes.last_mut() {
            scope.insert(name);
        }
    }
}
