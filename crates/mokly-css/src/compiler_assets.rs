//! Confined CSS assets and physical alias inventory.

use mokly_content_types::{stylesheet_content_type, stylesheet_extensions};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::routes;
use mokly_source_interface::tree::{FileKind, Node};

use crate::compiler::Preparation;
use crate::error::{AssetFailure, CssError, Result};
use crate::paths;
use crate::types::OpaqueAsset;

impl Preparation<'_> {
    fn confined_node(&self, path: &str) -> Option<Node> {
        let mut cursor = self.compiler.repo_root.clone();
        for part in path.split('/') {
            if matches!(part, "" | "." | "..") || part.contains(['\\', ':', '\0']) {
                return None;
            }
            cursor.push(part);
            let node = self.compiler.tree.project(&cursor).ok()??;
            if (node.lexical_kind == FileKind::Symlink
                && !cursor
                    .components()
                    .any(|part| part.as_os_str() == "node_modules"))
                || !node.identity.starts_with(&self.compiler.repo_root)
            {
                return None;
            }
        }
        self.compiler
            .tree
            .project(&cursor)
            .ok()?
            .filter(|node| node.kind == FileKind::File)
    }

    pub(crate) fn read(&self, path: &str) -> Option<Vec<u8>> {
        self.confined_node(path)?;
        self.compiler
            .tree
            .read(&self.compiler.repo_root.join(path))
            .ok()
    }

    pub(crate) fn alias(&mut self, path: &str, bytes: &[u8], importer: &str) {
        if let Ok(Some(node)) = self
            .compiler
            .tree
            .project(&self.compiler.repo_root.join(path))
            && let Ok(identity) = node.identity.strip_prefix(&self.compiler.repo_root)
        {
            let identity = identity.to_string_lossy().replace('\\', "/");
            if identity != path {
                if !identity.split('/').any(|part| part == "node_modules") {
                    self.result.repository_aliases.insert(path.into());
                    self.result.repository_aliases.insert(identity.clone());
                }
                self.result.inputs.insert(identity.clone(), bytes.to_vec());
                self.result
                    .imported_by
                    .entry(identity)
                    .and_modify(|origin| origin.stylesheet = importer.into())
                    .or_insert_with(|| importer.into());
            }
        }
    }

    pub(crate) fn record_package_import(&mut self, path: &str) {
        let root = &self.compiler.repo_root;
        let identity = self
            .compiler
            .tree
            .project(&root.join(path))
            .ok()
            .flatten()
            .and_then(|node| {
                node.identity
                    .strip_prefix(root)
                    .ok()
                    .map(|name| name.to_string_lossy().replace('\\', "/"))
            });
        for name in [Some(path), identity.as_deref()].into_iter().flatten() {
            if let Some(origin) = self.result.imported_by.get_mut(name) {
                origin.package_import = true;
            }
        }
    }

    pub(crate) fn asset(&mut self, stylesheet: &str, url: &str) -> Result<String> {
        if url.starts_with('/') {
            return Err(CssError::Asset {
                kind: AssetFailure::Absolute,
                message: MessageText::from(fixed!("root-absolute CSS url() is not portable in "))
                    .input(stylesheet)
                    .fixed(fixed!(": "))
                    .input(url)
                    .fixed(fixed!("; use a path relative to the stylesheet")),
            });
        }
        let (path, suffix) = url
            .find(['?', '#'])
            .map_or((url, ""), |index| (&url[..index], &url[index..]));
        let target = paths::resolve(stylesheet, path);
        let failure = || CssError::Asset {
            kind: AssetFailure::File,
            message: MessageText::from(fixed!(
                "CSS asset is not a regular file inside repoRoot in "
            ))
            .input(stylesheet)
            .fixed(fixed!(": "))
            .input(url)
            .fixed(fixed!(
                "; move it inside the repository or fix the relative path"
            )),
        };
        let target = target.ok_or_else(failure)?;
        if stylesheet_content_type(&target).is_none() {
            return Err(CssError::Asset {
                kind: AssetFailure::Extension,
                message: MessageText::from(fixed!("unsupported CSS asset extension in "))
                    .input(stylesheet)
                    .fixed(fixed!(": "))
                    .input(url)
                    .fixed(fixed!("; use "))
                    .input(stylesheet_extensions()),
            });
        }
        let asset_route = paths::route("assets", &target);
        if !paths::portable(&asset_route, true) {
            return Err(CssError::Asset {
                kind: AssetFailure::Route,
                message: MessageText::from(fixed!("CSS asset route is not portable: "))
                    .input(&target)
                    .fixed(fixed!(
                        "; rename every path segment to be URL-safe (letters, digits, dot, underscore, tilde or hyphen; @scope only after node_modules; no spaces or device names)"
                    )),
            });
        }
        if !self.result.assets.contains_key(&target) {
            let node = self.confined_node(&target).ok_or_else(failure)?;
            let digest = self
                .compiler
                .tree
                .digest_unretained(&node.identity)
                .ok()
                .ok_or_else(failure)?;
            let mut aliases = Vec::new();
            if let Ok(identity) = node.identity.strip_prefix(&self.compiler.repo_root) {
                let identity = identity.to_string_lossy().replace('\\', "/");
                if identity != target {
                    if !identity.split('/').any(|part| part == "node_modules") {
                        self.result.repository_aliases.insert(target.clone());
                        self.result.repository_aliases.insert(identity.clone());
                    }
                    self.result
                        .imported_by
                        .insert(identity.clone(), stylesheet.into());
                    aliases.push(identity);
                }
            }
            self.result.assets.insert(
                target.clone(),
                OpaqueAsset {
                    path: target.clone(),
                    source: node.identity,
                    digest,
                    aliases,
                },
            );
        }
        if let Some(asset) = self.result.assets.get(&target) {
            for alias in &asset.aliases {
                self.result
                    .imported_by
                    .insert(alias.clone(), stylesheet.into());
            }
        }
        self.result
            .imported_by
            .entry(target)
            .or_insert_with(|| stylesheet.into());
        Ok(routes::relative_url(&self.result.route, &asset_route).replace("%40", "@") + suffix)
    }
}
