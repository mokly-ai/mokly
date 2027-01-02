//! The links that lead to the folders of template imports and to the files in them, and those on the way
//! to a missing file. Another target gives other files.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use super::Plan;

/// The way from the written folder of a template import, from a link that it matches, or from a file
/// that a lookup did not find.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TemplateWay {
    /// The real path of the folder or of the file in the last bundle, or the written one without a file.
    pub directory: PathBuf,
    /// Each link on the way with its written target, and the first missing entry without one.
    pub places: BTreeMap<PathBuf, Option<PathBuf>>,
    /// Whether its changes start only some rebuilds in a row. No template import needs the way.
    pub limited: bool,
}

/// The ways by their written paths.
pub type TemplateWays = BTreeMap<PathBuf, TemplateWay>;

impl Plan {
    /// Watch each place on `ways` that the repository holds. A later way of a folder or a file
    /// replaces an earlier one.
    pub fn follow_templates(&mut self, ways: &TemplateWays) {
        let ways = ways.iter();
        self.template_ways
            .extend(ways.map(|(written, way)| (written.clone(), way.clone())));
    }

    /// The way of each folder where a template import starts, and of each link that one matches.
    pub fn template_ways(&self) -> &TemplateWays {
        &self.template_ways
    }

    /// Each way that leads through `path` or through an entry beside it, with the written folder. An
    /// import can write a link with other letters than the disk, and the platform names an entry with
    /// those of the disk. The caller looks at the disk, so a way through another entry does no harm.
    pub fn ways_through<'p>(
        &'p self,
        path: &'p Path,
    ) -> impl Iterator<Item = (&'p PathBuf, &'p TemplateWay)> {
        let through =
            move |place: &PathBuf| place.starts_with(path) || place.parent() == path.parent();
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
