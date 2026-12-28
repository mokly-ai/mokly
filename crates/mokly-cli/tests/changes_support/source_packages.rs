//! A repository whose workspace package keeps its source beside an ignored build.

use std::fs;
use std::path::PathBuf;

use tempfile::TempDir;

use crate::changes_support::{base, write};
use crate::links::link_directory;
use crate::{CONFIG_PATH, STYLESHEET_PATH};

/// Commits the package source and links the package into the catalogue.
pub fn workspace_fixture(config: &str, stylesheet: &str, additional: &[(&str, &str)]) -> TempDir {
    let mut files = vec![
        (
            ".gitignore",
            "node_modules/\nmokly-static/\npackages/ui/esm/\n",
        ),
        (
            "package.json",
            r#"{"name":"catalogue","private":true,"workspaces":["packages/*"]}"#,
        ),
        (CONFIG_PATH, config),
        (STYLESHEET_PATH, stylesheet),
        (
            "app/specs/card.mockup.tsx",
            "import {defineComponent} from '@mokly/mokly'; import {label} from '@acme/ui'; export const card=defineComponent({title:'Card',description:'',props:{},element:'ui-card',propSchema:{type:'object',additionalProperties:false,properties:{}},render:()=> <p className='workspace-card'>{label}</p>});",
        ),
        (
            "packages/ui/package.json",
            r#"{"name":"@acme/ui","exports":{".":"./esm/index.js","./skin.css":"./esm/skin.css"}}"#,
        ),
        (
            "packages/ui/source/index.ts",
            "export const label = 'Base source';",
        ),
        (
            "packages/ui/source/skin.css",
            ".workspace-card { --workspace-tone: base-source; }",
        ),
    ];
    files.extend_from_slice(additional);
    let root = base(&files);
    let path = root.path();
    let modules = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../node_modules");
    link_directory(&modules, &path.join("node_modules"));
    fs::create_dir_all(path.join("app/node_modules/@acme")).unwrap();
    link_directory(
        &path.join("packages/ui"),
        &path.join("app/node_modules/@acme/ui"),
    );
    root
}

/// A built package whose `tsconfig.json` names only other configurations.
pub fn shared_layout(config: &str, extends: &str, additional: &[(&str, &str)]) -> TempDir {
    let layout = format!(r#"{{"extends":{extends}}}"#);
    let mut files = vec![("packages/ui/tsconfig.json", layout.as_str())];
    files.extend_from_slice(additional);
    built(workspace_fixture(
        config,
        "@import '@acme/ui/skin.css';",
        &files,
    ))
}

/// Writes the ignored build output and changes the source after the base commit.
pub fn built(root: TempDir) -> TempDir {
    let path = root.path();
    write(
        path,
        "packages/ui/esm/index.js",
        "export const label = 'Build output';",
    );
    write(
        path,
        "packages/ui/esm/skin.css",
        ".workspace-card { --workspace-tone: build-output; }",
    );
    write(
        path,
        "packages/ui/source/index.ts",
        "export const label = 'Working source';",
    );
    write(
        path,
        "packages/ui/source/skin.css",
        ".workspace-card { --workspace-tone: working-source; }",
    );
    root
}
