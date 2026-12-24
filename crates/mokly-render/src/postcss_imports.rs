//! Name the workspace sources that a PostCSS plugin must inline in place of built files.

use mokly_css::error::Result;
use mokly_css::import_names::ImportNames;
use mokly_css::resolver::ImportResolver;

use crate::side::SideInputs;

/// Rename each import of `path` whose target the workspace source rule maps to a source.
pub(crate) fn select(
    side: &SideInputs,
    resolver: &dyn ImportResolver,
    path: &str,
    source: &str,
) -> Result<(String, ImportNames)> {
    ImportNames::select(path, source, |specifier| {
        Ok(resolver
            .workspace_source(path, specifier)?
            .map(|target| name(side, path, &target))
            .filter(|name| !misread(name)))
    })
}

/// The path from the importer to the source. The physical folder of a dependency name can
/// lie elsewhere on each side, so an importer with such a name gets the absolute path.
fn name(side: &SideInputs, importer: &str, target: &str) -> String {
    if importer.split('/').any(|part| part == "node_modules") {
        let absolute = side.source_root.join(target);
        return absolute.to_string_lossy().replace('\\', "/");
    }
    let from: Vec<_> = importer.split('/').collect();
    let to: Vec<_> = target.split('/').collect();
    let folders = &from[..from.len() - 1];
    let common = folders.iter().zip(&to).take_while(|(a, b)| a == b).count();
    let up = match folders.len() - common {
        0 => "./".into(),
        depth => "../".repeat(depth),
    };
    up + &to[common..].join("/")
}

/// Plugin resolvers read `#` and `?` as the end of a path and `//` as one separator, and
/// Tailwind does not unescape a CSS string. The plugin's own lookup then stays the better one.
fn misread(name: &str) -> bool {
    name.starts_with("//")
        || name
            .chars()
            .any(|part| matches!(part, '#' | '?' | '"' | '\\') || part.is_control())
}
