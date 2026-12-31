//! Source replacements retain proven usage and share identical encoded payloads.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_model::projection_usage;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::routes;
use mokly_model::usage::CatalogueUsage;

use crate::backend::Documents;
use crate::detail_encoding::DetailEncoder;
use crate::detail_family;
use crate::detail_publication::{PublicationKind, RecentDetails};
use crate::error::Result;
use crate::evidence::Completion;
use crate::revision_file::RevisionFile;
use crate::snapshot::Snapshot;

pub(crate) fn reuse_usage(
    details: &mut BTreeMap<String, EntryDetail>,
    index: &CatalogueReadModel,
    keys: &BTreeMap<String, String>,
    documents: &dyn Documents,
    previous: Option<&Snapshot>,
) -> BTreeMap<String, Completion> {
    let mut completed = BTreeMap::new();
    let Some(previous) = previous else {
        return completed;
    };
    if previous.index.identity != index.identity
        || previous.index.deployment_id != index.deployment_id
    {
        return completed;
    }
    for (path, detail) in details.iter_mut() {
        let Some(old) = previous.details.get(path) else {
            continue;
        };
        for view in &mut detail.views {
            let route = routes::view(path, view.viewport, view.color_scheme);
            let Some(key) = keys.get(&route) else {
                continue;
            };
            if Some(key) != previous.document_keys.get(&route) {
                continue;
            }
            if let Some(old) = old
                .views
                .iter()
                .find(|old| old.viewport == view.viewport && old.color_scheme == view.color_scheme)
                && matches!(old.usage, CatalogueUsage::Ready { .. })
                && let Some(usage) =
                    reusable(documents, previous.documents.as_ref(), &route, &old.usage)
            {
                view.usage = usage;
                completed.insert(route, Completion::Ready);
            }
        }
    }
    let refs = details
        .iter()
        .map(|(path, detail)| (path.clone(), detail))
        .collect();
    for (path, workspace) in projection_usage::workspaces(&refs, index) {
        if let Some(detail) = details.get_mut(&path) {
            detail.workspace = Some(workspace);
        }
    }
    completed
}

/// The usage that a replacement can publish for a view with published ready usage. With
/// a host origin, it is the usage that the new backend took together with its record, so
/// a later probe verdict of either generation reaches it. Otherwise no verdict exists.
fn reusable(
    documents: &dyn Documents,
    previous: &dyn Documents,
    route: &str,
    published: &CatalogueUsage,
) -> Option<CatalogueUsage> {
    if previous.render_record(route).is_some() || documents.render_record(route).is_some() {
        documents
            .reused_usage(route)
            .map(|usage| usage.as_ref().clone())
    } else {
        Some(published.clone())
    }
}

pub(crate) fn encode_details(
    details: BTreeMap<String, EntryDetail>,
    index: &mut CatalogueReadModel,
    previous: Option<&Snapshot>,
    recent: &mut RecentDetails,
    files: &mut BTreeMap<String, RevisionFile>,
    encoder: &dyn DetailEncoder,
    documents: &Arc<dyn Documents>,
) -> Result<BTreeMap<String, Arc<EntryDetail>>> {
    let sources = details
        .into_iter()
        .map(|(path, detail)| (path, Arc::new(detail)))
        .collect();
    let mut result = BTreeMap::new();
    let layout = detail_family::layout(index);
    let previous = previous.map(|snapshot| (snapshot, detail_family::layout(&snapshot.index)));
    recent.retain_paths(&layout);
    for (path, paths) in layout {
        let route = detail_family::route(&path);
        let mut members = detail_family::members(&paths, &sources)?;
        let adjacent = match &previous {
            Some((snapshot, layout)) => detail_family::previous(snapshot, layout, &path, &route)?,
            None => None,
        };
        let file = recent.publish(
            PublicationKind::Rebuild,
            &mut members,
            adjacent.as_ref().map(|(members, file)| (members, *file)),
            index.revision,
            encoder,
            documents,
        )?;
        detail_family::install(index, &mut result, &path, members)?;
        files.insert(route, file);
    }
    Ok(result)
}
