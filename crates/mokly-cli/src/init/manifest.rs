//! Read package setup inputs and add only missing dependency and script keys.

use std::path::Path;

use mokly_cli::grammar::ScreenKind;
use mokly_cli::version::VERSION;

use super::error::{InitError, ManifestError};
use super::manifest_edit::{Editor, Field, Object};
use super::paths::between;
use super::places::DEFAULT_CONFIG;
use super::react_version::supports_react;

const MOKLY: &str = "@mokly/mokly";

pub(super) struct PackageJson<'a> {
    source: &'a str,
    root: Object<'a>,
    dependencies: Option<Object<'a>>,
    dev_dependencies: Option<Object<'a>>,
    scripts: Option<Object<'a>>,
}

impl<'a> PackageJson<'a> {
    pub(super) fn parse(bytes: &'a [u8], path: &Path) -> Result<Self, InitError> {
        match Self::read(bytes) {
            Ok(package) => Ok(package),
            Err(source) => Err(InitError::PackageInvalid {
                path: path.into(),
                source,
            }),
        }
    }

    fn read(bytes: &'a [u8]) -> Result<Self, ManifestError> {
        let source = match str::from_utf8(bytes) {
            Ok(source) => source,
            Err(source) => return Err(ManifestError::Encoding(source)),
        };
        let root = Object::parse(source)?;
        let dependencies = root.section("dependencies")?;
        let dev_dependencies = root.section("devDependencies")?;
        let scripts = root.section("scripts")?;
        Ok(Self {
            source,
            root,
            dependencies,
            dev_dependencies,
            scripts,
        })
    }

    pub(super) fn screen(&self) -> ScreenKind {
        if self.has_supported_react("react") && self.has_supported_react("react-dom") {
            ScreenKind::React
        } else {
            ScreenKind::Html
        }
    }

    fn has_supported_react(&self, name: &str) -> bool {
        self.dependency_sections().any(|section| {
            section
                .string(name)
                .is_some_and(|declared| supports_react(&declared))
        })
    }

    fn dependency_sections(&self) -> impl Iterator<Item = &Object<'_>> {
        self.dependencies.iter().chain(&self.dev_dependencies)
    }

    pub(super) fn update(&self, directory: &Path, config: &Path) -> Result<Vec<u8>, InitError> {
        let suffix = script_suffix(directory, config)?;
        let serve = format!("mokly serve{suffix}");
        let check = format!("mokly build --strict --no-changes{suffix}");
        let scripts: Vec<_> = [("mokly", serve.as_str()), ("mokly:check", check.as_str())]
            .into_iter()
            .filter(|(key, _)| {
                !self
                    .scripts
                    .as_ref()
                    .is_some_and(|scripts| scripts.contains(key))
            })
            .collect();
        let version = format!("^{VERSION}");
        let dependency = [(MOKLY, version.as_str())];
        let mut editor = Editor::new(self.source, &self.root);
        let mut extra_root_fields = Vec::new();
        if !self
            .dependency_sections()
            .any(|section| section.contains(MOKLY))
        {
            if let Some(dev_dependencies) = &self.dev_dependencies {
                editor.insert(dev_dependencies, &[Field::Text(MOKLY, &version)]);
            } else {
                extra_root_fields.push(Field::Group("devDependencies", &dependency));
            }
        }
        if let Some(scripts_section) = &self.scripts {
            let fields: Vec<_> = scripts
                .iter()
                .map(|(key, value)| Field::Text(key, value))
                .collect();
            editor.insert(scripts_section, &fields);
        } else {
            extra_root_fields.push(Field::Group("scripts", &scripts));
        }
        editor.insert(&self.root, &extra_root_fields);
        Ok(editor.finish().into_bytes())
    }
}

fn script_suffix(directory: &Path, config: &Path) -> Result<String, InitError> {
    let path = between(config, directory)?;
    if path == DEFAULT_CONFIG {
        return Ok(String::new());
    }
    let path = if path.starts_with('-') {
        format!("./{path}")
    } else {
        path
    };
    let needs_quotes = path.chars().any(|character| {
        character.is_whitespace() || "\"'\\$`&;|<>()*?![]{}#~%^".contains(character)
    });
    let path = if needs_quotes && !cfg!(windows) {
        let mut quoted = String::from("\"");
        for character in path.chars() {
            if matches!(character, '"' | '\\' | '$' | '`') {
                quoted.push('\\');
            }
            quoted.push(character);
        }
        quoted.push('"');
        quoted
    } else if needs_quotes {
        format!("\"{path}\"")
    } else {
        path
    };
    Ok(format!(" --config {path}"))
}
