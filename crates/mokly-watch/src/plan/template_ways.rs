//! The links that lead to the folders of template imports. Another target gives other files.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use super::Plan;

/// The way from the written folder of a template import to its real one.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TemplateWay {
    /// The real path of the folder in the last bundle.
    pub directory: PathBuf,
    /// Each link on the way with its written target, and the first missing entry without one.
    pub places: BTreeMap<PathBuf, Option<PathBuf>>,
}

/// The way of each folder where a template import starts, by its written path.
pub type TemplateWays = BTreeMap<PathBuf, TemplateWay>;

impl Plan {
    /// Watch each place on `ways` that the repository holds, instead of those of earlier ones.
    pub fn follow_templates(&mut self, ways: &TemplateWays) {
        self.template_ways.clone_from(ways);
    }

    /// The way of each folder where a template import starts.
    pub fn template_ways(&self) -> &TemplateWays {
        &self.template_ways
    }

    /// Each way that leads through `path`, with the written folder. The platform names an entry with
    /// the letters of the disk, and an import can write a link in another letter case where the disk
    /// allows it. The caller looks at the disk, so a way through another entry does no harm.
    pub fn ways_through<'p>(
        &'p self,
        path: &'p Path,
    ) -> impl Iterator<Item = (&'p PathBuf, &'p TemplateWay)> {
        let path = lowercase(path);
        let through = move |place: &PathBuf| lowercase(place).starts_with(&path);
        let ways = self.template_ways.iter();
        ways.filter(move |(_, way)| self.places(way).any(&through))
    }

    /// The places of `way` that get a watch.
    pub fn places<'p>(&'p self, way: &'p TemplateWay) -> impl Iterator<Item = &'p PathBuf> {
        let places = way.places.keys();
        places.filter(|path| path.starts_with(&self.repository) && !self.generated(path))
    }

    /// The places of all ways that get a watch.
    pub(super) fn template_places(&self) -> impl Iterator<Item = &PathBuf> {
        let ways = self.template_ways.values();
        ways.flat_map(|way| self.places(way))
    }

    /// Keep the places of `previous` beside those of this plan.
    pub(super) fn keep_ways(&mut self, previous: &Self) {
        for (written, way) in &previous.template_ways {
            let kept = self.template_ways.entry(written.clone());
            let kept = kept.or_insert_with(|| way.clone());
            for (place, target) in &way.places {
                let place = kept.places.entry(place.clone());
                place.or_insert_with(|| target.clone());
            }
        }
    }
}

fn lowercase(path: &Path) -> PathBuf {
    path.to_string_lossy().to_lowercase().into()
}
