//! The links that lead to the folders of template imports and to the files in them, those on the way to a
//! missing file, and those on the way to a folder that a plugin reported. Another target gives other
//! files.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use super::Plan;

/// How many rebuilds in a row the changes of a way start.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Limit {
    /// A template import needs the way, so each change counts.
    None,
    /// The changes of the way count by themselves.
    Own,
    /// The way ends at a place that needs a file, and a folder there counts as none. The changes of
    /// all such ways count together, because a build can fill another place in each run.
    Place,
    /// The changes of all such ways count together. A plugin can report a new folder in each run.
    Shared,
}

impl Limit {
    /// The path that counts the changes of the way of `written`, or none without a limit.
    pub fn counter(self, written: &Path) -> Option<&Path> {
        match self {
            Self::None => None,
            Self::Own => Some(written),
            Self::Place => Some(Path::new("/")),
            Self::Shared => Some(Path::new("")),
        }
    }
}

/// The way from the written folder of a template import, from a link that it matches, from a file that a
/// lookup did not find, or from a folder that a plugin reported.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TemplateWay {
    /// The real path of the folder or of the file in the last bundle, or the written one without a file.
    pub directory: PathBuf,
    /// Each link on the way with its written target, and the first missing entry without one.
    pub places: BTreeMap<PathBuf, Option<PathBuf>>,
    /// What counts its changes.
    pub limit: Limit,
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
        self.collect_places();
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

    /// Whether `path` is a place that needs a file and whose way has a limit.
    pub fn limits(&self, path: &Path) -> bool {
        let way = self.template_ways.get(path);
        way.is_some_and(|way| way.limit == Limit::Place)
    }

    /// The places of `way` that get a watch.
    pub fn places<'p>(&'p self, way: &'p TemplateWay) -> impl Iterator<Item = &'p PathBuf> {
        way.places.keys().filter(|path| self.follows(path))
    }

    /// The places of all ways at `path` or below it that get a watch.
    pub(super) fn places_below<'p>(&'p self, path: &'p Path) -> impl Iterator<Item = &'p PathBuf> {
        let places = self.way_places.range(path.to_owned()..);
        let places = places.take_while(move |place| place.starts_with(path));
        places.filter(|place| self.follows(place))
    }

    /// Whether a place on a way gets a watch. A root that a caller adds later can change the answer.
    pub(super) fn follows(&self, place: &Path) -> bool {
        place.starts_with(&self.repository) && !self.generated(place)
    }

    /// A plan can have thousands of ways, so no look at one path reads each of them.
    fn collect_places(&mut self) {
        let ways = self.template_ways.values();
        self.way_places = ways.flat_map(|way| way.places.keys()).cloned().collect();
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
        self.collect_places();
    }
}
