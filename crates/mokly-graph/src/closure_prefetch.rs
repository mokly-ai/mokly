//! Batch only known, confined closure targets without guessing adjacent Git files.

use std::collections::BTreeSet;

use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::closure::Walker;
use crate::error::{Result, invalid};
use crate::reference_index::ReferenceEdge;
use crate::references::ResourceReference;
use crate::urls::local_target;

pub(crate) fn prefetch(
    walker: &Walker,
    source: &str,
    references: &[ResourceReference],
) -> Result<()> {
    let mut urls = references.iter().map(|reference| reference.url.as_str());
    read(walker, source, &mut urls)
}

pub(crate) fn edges(walker: &Walker, source: &str, edges: &[ReferenceEdge]) -> Result<()> {
    read(
        walker,
        source,
        &mut edges.iter().map(|edge| edge.url.as_str()),
    )
}

fn read(walker: &Walker, source: &str, urls: &mut dyn Iterator<Item = &str>) -> Result<()> {
    let mut paths = BTreeSet::new();
    for url in urls {
        let Ok(Some(route)) = local_target(source, url) else {
            continue;
        };
        if route.starts_with("static/mokly-generated/")
            || walker.index.get(&route).is_some()
            || !(route.ends_with(".css") || route.ends_with(".html") || route.ends_with(".htm"))
        {
            continue;
        }
        if let Some(path) = route.strip_prefix("static/")
            && let Ok(file) = walker.policy.check(path)
        {
            paths.insert(file.absolute);
        }
    }
    if paths.is_empty() {
        return Ok(());
    }
    match walker.tree.prefetch(&paths.into_iter().collect::<Vec<_>>()) {
        Ok(()) => Ok(()),
        Err(error) => Err(invalid(
            source,
            MessageText::from(fixed!("resource prefetch failed: ")).input(error),
        )),
    }
}
