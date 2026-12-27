//! Watch rules whose folder lies behind a link inside the repository.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_catalogue::config_types::{ResolvedConfig, WatchAction, WatchRule};

use crate::event::{Action, Event, Kind};
use crate::pattern;

use super::Plan;

/// Each path of a rule that starts an action, with this action.
pub(super) fn paths(rule: &WatchRule) -> impl Iterator<Item = (&String, Action)> {
    let action = action(&rule.action);
    rule.paths
        .iter()
        .filter_map(move |path| Some((path, action?)))
}

fn action(action: &WatchAction) -> Option<Action> {
    match action {
        WatchAction::Ignore => None,
        WatchAction::Rebuild => Some(Action::Rebuild),
        WatchAction::Reload => Some(Action::Reload),
    }
}

/// A change that a watch rule matches only as it is written, through a link.
pub struct Linked<'p> {
    /// The written folder of the rule.
    pub rule: &'p Path,
    /// The written path, or the written folder for a move of its real folder.
    pub path: PathBuf,
    /// The action of the rule.
    pub action: Action,
}

impl Linked<'_> {
    /// Whether the real folder of the rule or a folder above it moved.
    pub fn whole(&self) -> bool {
        self.path == self.rule
    }
}

impl Plan {
    /// The written folder of each watch rule of `config` that starts an action.
    pub fn rule_folders(config: &ResolvedConfig) -> BTreeSet<PathBuf> {
        let rules = config.input.watch.iter().flat_map(|watch| &watch.rules);
        let paths = rules.flatten().flat_map(paths);
        let folders = paths.map(|(path, _)| pattern::rule_root(&config.repo_root, path));
        folders.collect()
    }

    /// Watch the real folder of each written rule folder of `links` too. The platform names a move
    /// of the real folder only there.
    pub fn link_rules(&mut self, links: &BTreeMap<PathBuf, PathBuf>) {
        for (written, real) in links {
            if !self.generated(real)
                && self.roots.contains(written)
                && let Some(action) = self.movable.get(written).copied()
            {
                if self.roots.insert(real.clone()) {
                    self.linked_roots.insert(real.clone());
                }
                for folder in real.ancestors() {
                    let place = self.linked_moves.entry(folder.to_owned());
                    let place = place.or_insert_with(|| (written.clone(), action));
                    if place.1 < action {
                        *place = (written.clone(), action);
                    }
                }
                self.links.insert(written.clone(), real.clone());
            }
        }
    }

    /// Whether `other` has the same roots, apart from the real folders behind rule links. A new
    /// target of such a link changes no input of a preparation.
    pub fn same_roots(&self, other: &Self) -> bool {
        self.own_roots().eq(other.own_roots())
    }

    fn own_roots(&self) -> impl Iterator<Item = &PathBuf> {
        let roots = self.roots.iter();
        roots.filter(|root| !self.linked_roots.contains(*root))
    }

    /// The match of the rules for the written path of `event`, and for a move of a real folder or
    /// of a folder above it. The watch of the written path does not follow a new folder behind the
    /// link, so this event can be the only one of a change.
    pub fn behind_link(&self, event: &Event) -> Option<Linked<'_>> {
        let directory = event.kind == Kind::Directory;
        let place = self.linked_moves.get(&event.path);
        let place = place.filter(|_| directory || event.kind == Kind::Membership);
        let moved = place.map(|(rule, action)| Linked {
            rule,
            path: rule.clone(),
            action: *action,
        });
        if self.generated(&event.path) {
            return moved;
        }
        let matches = self.links.iter().filter_map(|(rule, real)| {
            let path = below(real, rule, &event.path)?;
            let action = self.rule(&path).filter(|_| !self.denies(&path, directory));
            action.map(|action| Linked { rule, path, action })
        });
        matches.chain(moved).max_by_key(|linked| linked.action)
    }

    /// Whether only a rule link puts a watch on `directory`. Such a watch tells of the changes that
    /// `behind_link` matches, and a file that no rule matches there is no input.
    pub fn only_linked(&self, directory: &Path) -> bool {
        let below = |root: &PathBuf| directory.starts_with(root);
        !self.movable.contains_key(directory)
            && !self.ancestors.contains_key(directory)
            && !self.own_roots().any(below)
            && (self.linked_moves.contains_key(directory) || self.linked_roots.iter().any(below))
    }

    /// The path under each written rule folder that leads to `path`.
    pub(super) fn written(&self, path: &Path) -> impl Iterator<Item = PathBuf> {
        let links = self.links.iter();
        links.filter_map(move |(written, real)| below(real, written, path))
    }

    /// The action of the first rule that matches `path`.
    pub(super) fn rule(&self, path: &Path) -> Option<Action> {
        let suffix = path.strip_prefix(&self.repository).ok()?;
        let mut rules = self.rules.iter();
        action(&rules.find(|(_, globs)| globs.is_match(suffix))?.0)
    }
}

/// `path` in `real`, as a path in `written`.
fn below(real: &Path, written: &Path, path: &Path) -> Option<PathBuf> {
    let suffix = path.strip_prefix(real).ok()?;
    Some(if suffix.as_os_str().is_empty() {
        written.into()
    } else {
        written.join(suffix)
    })
}
