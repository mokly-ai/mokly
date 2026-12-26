//! Parse package JavaScript requests and validate their complete local inventory.

use std::collections::BTreeSet;

use mokly_graph::urls::decode_path;
use mokly_model::output::artifact::File;
use mokly_model::routes;
use oxc_allocator::Allocator;
use oxc_ast::ast::{Argument, BinaryOperator, CallExpression, Expression, ImportExpression};
use oxc_ast_visit::{Visit, walk};
use oxc_parser::{ParseOptions, Parser};
use oxc_span::SourceType;

use crate::error::{Error, Result};

/// Find the literal mock calls that Storybook can read from a preview file.
///
/// Storybook compiles the preview file before it looks for the calls, so
/// type-only wrappers such as `as` and `!`, and a `+` between string literals,
/// do not hide a call.
pub fn preview_calls_mock(text: &str) -> bool {
    let allocator = Allocator::default();
    let parsed = Parser::new(&allocator, text, SourceType::tsx())
        .with_options(ParseOptions {
            preserve_parens: false,
            ..ParseOptions::default()
        })
        .parse();
    let mut mocks = MockCalls(false);
    if !parsed.panicked {
        mocks.visit_program(&parsed.program);
    }
    mocks.0
}

struct MockCalls(bool);

impl<'a> Visit<'a> for MockCalls {
    fn visit_call_expression(&mut self, call: &CallExpression<'a>) {
        if self.0 {
            return;
        }
        let member = match call.callee.get_inner_expression() {
            Expression::StaticMemberExpression(item) => {
                !item.optional && item.property.name == "mock" && is_sb(&item.object)
            }
            Expression::ComputedMemberExpression(item) => {
                !item.optional
                    && matches!(item.expression, Expression::Identifier(ref name) if name.name == "mock")
                    && is_sb(&item.object)
            }
            _ => false,
        };
        let module = call
            .arguments
            .first()
            .and_then(Argument::as_expression)
            .map(Expression::get_inner_expression);
        let target = match module {
            Some(Expression::ImportExpression(import)) => {
                match import.source.get_inner_expression() {
                    Expression::TemplateLiteral(template) => template.expressions.is_empty(),
                    source => is_joined_string(source),
                }
            }
            Some(name) => is_joined_string(name),
            None => false,
        };
        self.0 = !call.optional && member && target;
        if !self.0 {
            walk::walk_call_expression(self, call);
        }
    }
}

fn is_sb(expression: &Expression<'_>) -> bool {
    matches!(expression.get_inner_expression(), Expression::Identifier(name) if name.name == "sb")
}

/// Whether an expression is a string literal, or a `+` of only string literals.
///
/// esbuild, which compiles the preview file for Storybook, also joins some
/// other constants. It keeps a joined template literal as a template literal,
/// which Storybook does not read as a direct module name.
fn is_joined_string(expression: &Expression<'_>) -> bool {
    match expression.get_inner_expression() {
        Expression::StringLiteral(_) => true,
        Expression::BinaryExpression(sum) => {
            sum.operator == BinaryOperator::Addition
                && is_joined_string(&sum.left)
                && is_joined_string(&sum.right)
        }
        _ => false,
    }
}

/// Every decoded static, re-export, and literal dynamic request names an owned file.
///
/// Each `mokly-viewer/**/*.js` file parses as an ES module with the oxc parser,
/// so comments, quoted prose, regular expressions, and `import.meta` are never
/// requests. A request drops its query and hash suffix before the lookup. Only
/// `./`, `../`, and single-slash specifiers are local, so a relative specifier
/// that contains `+` or `:` resolves like any other.
pub fn validate(files: &[File]) -> Result<()> {
    let paths: BTreeSet<_> = files.iter().map(|file| file.path.as_str()).collect();
    for file in files
        .iter()
        .filter(|file| file.path.starts_with("mokly-viewer/") && file.path.ends_with(".js"))
    {
        let text = match std::str::from_utf8(&file.bytes) {
            Ok(text) => text,
            Err(_) => {
                return Err(Error::ModuleEncoding {
                    path: file.path.clone(),
                });
            }
        };
        let allocator = Allocator::default();
        let parsed = Parser::new(&allocator, text, SourceType::mjs()).parse();
        if let Some(diagnostic) = parsed.diagnostics.first() {
            let offset = diagnostic
                .labels
                .first()
                .map_or(0, |label| label.offset() as usize)
                .min(text.len());
            let prefix = text.get(..offset).unwrap_or("");
            let line = prefix.bytes().filter(|byte| *byte == b'\n').count() + 1;
            let column = prefix.rsplit('\n').next().unwrap_or("").chars().count() + 1;
            return Err(Error::ModuleSyntax {
                path: file.path.clone(),
                line,
                column,
            });
        }
        let mut requests = Requests(
            parsed
                .module_record
                .requested_modules
                .keys()
                .map(|value| value.to_string())
                .collect(),
        );
        requests.visit_program(&parsed.program);
        for request in requests.0 {
            let path = request.split(['?', '#']).next().unwrap_or(&request);
            let target = if path.starts_with("./")
                || path.starts_with("../")
                || (path.starts_with('/') && !path.starts_with("//"))
            {
                decode_path(path).ok().and_then(|path| {
                    if let Some(relative) = path.strip_prefix('/') {
                        if relative
                            .split('/')
                            .any(|part| matches!(part, "" | "." | ".."))
                        {
                            None
                        } else {
                            Some(relative.into())
                        }
                    } else {
                        routes::resolve(&file.path, &path)
                    }
                })
            } else {
                None
            };
            if !target
                .as_ref()
                .is_some_and(|target| paths.contains(target.as_str()))
            {
                return Err(Error::ModuleReference {
                    path: file.path.clone(),
                    request,
                });
            }
        }
    }
    Ok(())
}

/// Module requests: the module record's static imports and re-exports, plus
/// each dynamic import whose source is a string literal or a template literal
/// without expressions. A computed source is never evaluated.
#[derive(Default)]
struct Requests(Vec<String>);
impl<'a> Visit<'a> for Requests {
    fn visit_import_expression(&mut self, expression: &ImportExpression<'a>) {
        match &expression.source {
            Expression::StringLiteral(value) => self.0.push(value.value.to_string()),
            Expression::TemplateLiteral(value) if value.expressions.is_empty() => {
                if let Some(cooked) = value
                    .quasis
                    .first()
                    .and_then(|part| part.value.cooked.as_ref())
                {
                    self.0.push(cooked.to_string());
                }
            }
            _ => {}
        }
        walk::walk_import_expression(self, expression);
    }
}
