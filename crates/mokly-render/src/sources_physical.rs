//! The physical files behind the logical dependency names of one side.

use std::path::{Path, PathBuf};

use mokly_compare::ancestor_roots;
use mokly_source_interface::error::Result;
use mokly_source_interface::tree::SourceTree;

use crate::sources::SideTree;

impl SideTree {
    /// The repository path of the file that a logical path reaches, or, inside an
    /// installation, the logical name of its real path. A projection keeps the logical
    /// path instead, so two links of one installed file have two projected identities.
    pub(crate) fn physical_file(&self, path: &Path) -> Result<Option<PathBuf>> {
        if let Some((source, _)) = self.source(path)? {
            return Ok(Some(source));
        }
        let Some((_, installed, _)) = self.mapped(path) else {
            return self.sources.physical(path);
        };
        let Some(node) = self.dependencies.project(&installed)? else {
            return Ok(None);
        };
        if let Some(source) = self.source_alias(&node.identity) {
            return self.sources.physical(&source);
        }
        for (index, root) in self.dependency_roots.iter().enumerate() {
            let real = self.dependencies.project(root)?.map(|root| root.identity);
            let below = real
                .iter()
                .chain([root])
                .find_map(|root| node.identity.strip_prefix(root).ok());
            if let Some(below) = below {
                let logical = self.root.join(ancestor_roots::logical(index));
                return Ok(Some(logical.join(below)));
            }
        }
        Ok(self.project(path)?.map(|node| node.identity))
    }
}
