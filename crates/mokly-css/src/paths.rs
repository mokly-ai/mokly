//! Portable delivery routes and confined stylesheet-relative asset paths.

use std::array;
use std::borrow::Cow;

use mokly_model::paths::is_windows_device_name;
use mokly_model::routes;

use crate::types::ViteRouteSetup;

/// The segment after the base folder in the route of a later app setup graph.
const APP_SETUP_SEGMENT: &str = "vite-app";

/// Build a generated route from a logical path.
pub fn route(namespace: &str, path: &str) -> String {
    let mut route = String::with_capacity(namespace.len() + 1 + path.len());
    route.push_str(namespace);
    for part in path.split('/') {
        route.push('/');
        route.push_str(&route_segment(part));
    }
    route
}

/// Build the route of the renderer copy of a later graph, which names the setup of the
/// graph: `styles/{folder path}/{module path}` for Storybook's merged setup of a folder,
/// and `styles/{base folder path}/vite-app/{module path}` for an app setup. Each folder
/// segment that cannot form a route takes the escape, so the repository root, one empty
/// segment, becomes `x~`.
pub(crate) fn prefixed_renderer_route(setup: &ViteRouteSetup, module: &str) -> String {
    let (folder, app) = match setup {
        ViteRouteSetup::Storybook(folder) => (folder, false),
        ViteRouteSetup::App(base) => (base, true),
    };
    let mut prefix = String::from("styles");
    for source in folder.split('/') {
        let part = route_segment(source);
        let mut ancestors = prefix.rsplit('/');
        let parents = array::from_fn(|_| ancestors.next().unwrap_or_default());
        let part = if portable_segment(&part, parents, false) {
            part
        } else {
            Cow::Owned(escape_segment(source))
        };
        prefix.push('/');
        prefix.push_str(&part);
    }
    if app {
        prefix.push('/');
        prefix.push_str(APP_SETUP_SEGMENT);
    }
    route(&prefix, module)
}

/// Encode a route segment as `x~` followed by lowercase hexadecimal UTF-8 bytes.
pub fn escape_segment(segment: &str) -> String {
    let hex: String = segment.bytes().map(|byte| format!("{byte:02x}")).collect();
    format!("x~{hex}")
}

fn route_segment(part: &str) -> Cow<'_, str> {
    match part
        .strip_prefix('.')
        .filter(|_| !matches!(part, "." | ".."))
    {
        Some(name) => Cow::Owned(format!("dot-{name}")),
        None => Cow::Borrowed(part),
    }
}

/// Check an imported CSS or asset route before it becomes public.
pub fn portable(path: &str, asset: bool) -> bool {
    let mut parents = ["", "", ""];
    path.split('/').all(|part| {
        let valid = portable_segment(part, parents, asset);
        parents.rotate_right(1);
        parents[0] = part;
        valid
    })
}

fn portable_segment(part: &str, parents: [&str; 3], asset: bool) -> bool {
    let scope_allowed = parents[0] == "node_modules"
        || matches!(
            parents,
            [index, "dot-mokly-roots", "node_modules"]
                if !index.is_empty()
                    && !index.starts_with('0')
                    && index.bytes().all(|byte| byte.is_ascii_digit())
        );
    let name = if scope_allowed {
        part.strip_prefix('@').unwrap_or(part)
    } else {
        part
    };
    !name.is_empty()
        && name
            .as_bytes()
            .first()
            .is_some_and(|c| c.is_ascii_alphanumeric() || (!asset && b"_-".contains(c)))
        && name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._~-".contains(&c))
        && !name.ends_with('.')
        && !is_windows_device_name(name.split('.').next().unwrap_or(name))
}

/// Relative authored path, confined to the repository namespace.
pub fn resolve(stylesheet: &str, url: &str) -> Option<String> {
    routes::resolve(stylesheet, url)
}

/// The path that `written` names in a folder, as text without empty or dot segments.
pub(crate) fn inside(folder: &str, written: &str) -> Option<String> {
    if written.contains('\\') {
        return None;
    }
    let mut parts: Vec<_> = folder.split('/').filter(|part| !part.is_empty()).collect();
    for part in written.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                parts.pop()?;
            }
            part => parts.push(part),
        }
    }
    Some(parts.join("/"))
}

/// URL forms that never enter local asset delivery.
pub fn external(value: &str) -> bool {
    let lower = value.to_ascii_lowercase();
    lower.starts_with("http:")
        || lower.starts_with("https:")
        || lower.starts_with("data:")
        || value.starts_with("//")
        || value.starts_with('#')
}

#[cfg(test)]
#[path = "_tests_/paths_tests.rs"]
mod paths_tests;
