//! A later root drops a plain stylesheet that an earlier root delivered under another
//! name of the same file.

use mokly_test_support::capture::Trace;

use super::support::{Consumer, link_directory, unlink_directory};

const THEME: &str = ".theme {color: teal}";

/// A package with one stylesheet, its real folder, and the folder of the link to it.
struct Package {
    /// The folder of the renderer, the preview, and the entries, with a final slash.
    base: &'static str,
    package_roots: &'static str,
    real: &'static str,
    link: &'static str,
}

/// A workspace package, an installed package in the store of its package manager, and
/// such a package in an installation that no package root selects.
const PACKAGES: [Package; 3] = [
    Package {
        base: "",
        package_roots: r#"["vendor"]"#,
        real: "packages/fixture-theme",
        link: "vendor/node_modules/fixture-theme",
    },
    Package {
        base: "",
        package_roots: r#"["vendor"]"#,
        real: "vendor/node_modules/.store/one/fixture-theme",
        link: "vendor/node_modules/fixture-theme",
    },
    Package {
        base: "site/",
        package_roots: "[]",
        real: "site/node_modules/.store/one/fixture-theme",
        link: "site/node_modules/fixture-theme",
    },
];

const RENDERER: &str = "export default ({node}) => <main>{node}</main>;";
const IMPORT: &str = "@import 'fixture-theme/theme.css';";

fn linked(package: &Package) -> Consumer {
    let consumer = Consumer::single();
    let base = package.base;
    std::fs::remove_dir_all(consumer.root().join("specs")).unwrap();
    consumer.write(
        "mokly.config.json",
        &format!(
            r#"{{"colorSchemes":["light"],"roots":[{{"dir":"{base}specs"}}],
                "renderer":"{base}renderer.tsx","storybook":"{base}.storybook",
                "moduleResolution":{{"packageRoots":{}}}}}"#,
            package.package_roots
        ),
    );
    consumer.write("vendor/package.json", r#"{"name":"vendor"}"#);
    consumer.write(&format!("{base}.storybook/main.mjs"), "export default {};");
    install(&consumer, package.real);
    let link = consumer.root().join(package.link);
    std::fs::create_dir_all(link.parent().unwrap()).unwrap();
    link_directory(
        &dunce::canonicalize(consumer.root().join(package.real)).unwrap(),
        &link,
    );
    consumer.write(&format!("{base}renderer.tsx"), RENDERER);
    consumer.write(
        &format!("{base}specs/home.mockup.tsx"),
        "import {defineScreen} from '@mokly/mokly'; import './home.css'; \
         export default defineScreen({title:'Home',description:'',props:{},render:()=> <p>Home</p>});",
    );
    consumer.write(
        &format!("{base}specs/label.stories.tsx"),
        "import './label.css'; export default { render: () => <p>Label</p> }; \
         export const Primary = {};",
    );
    for name in ["home", "label"] {
        consumer.write(
            &format!("{base}specs/{name}.css"),
            &format!("{IMPORT} .{name} {{color: navy}}"),
        );
    }
    consumer
}

fn install(consumer: &Consumer, folder: &str) {
    consumer.write(
        &format!("{folder}/package.json"),
        r#"{"name":"fixture-theme"}"#,
    );
    consumer.write(&format!("{folder}/theme.css"), THEME);
}

/// The delivered roots of a base folder whose stylesheet has the rule of the package.
fn with_theme(consumer: &Consumer, base: &str) -> Vec<&'static str> {
    let generation = consumer.generation(consumer.prepare().unwrap());
    [
        "renderer.tsx",
        "dot-storybook/preview.tsx",
        "specs/home.mockup.tsx",
        "specs/label.stories.tsx",
    ]
    .into_iter()
    .filter(|root| {
        let css = generation
            .resource(&format!("styles/{base}{root}.css"))
            .unwrap();
        css.is_some_and(|css| str::from_utf8(&css).unwrap().contains(".theme"))
    })
    .collect()
}

#[test]
fn a_nested_import_of_a_linked_file_drops_when_javascript_delivered_it() {
    for package in PACKAGES {
        let consumer = linked(&package);
        let base = package.base;
        assert_eq!(
            with_theme(&consumer, base),
            ["specs/home.mockup.tsx", "specs/label.stories.tsx"],
            "no earlier root: {}",
            package.real
        );
        consumer.write(
            &format!("{base}.storybook/preview.tsx"),
            "import 'fixture-theme/theme.css'; export default {};",
        );
        assert_eq!(
            with_theme(&consumer, base),
            ["dot-storybook/preview.tsx", "specs/home.mockup.tsx"],
            "preview: {}",
            package.real
        );
        consumer.write(
            &format!("{base}renderer.tsx"),
            &format!("import 'fixture-theme/theme.css'; {RENDERER}"),
        );
        assert_eq!(
            with_theme(&consumer, base),
            ["renderer.tsx"],
            "renderer: {}",
            package.real
        );
    }
}

/// Both versions have equal bytes. The renderer imports the first version by its real
/// path, so only the link of the entry changes, and every key and digest stays equal.
#[test]
fn a_changed_link_target_with_equal_bytes_restores_the_import_of_the_entry() {
    let [_, package, _] = PACKAGES;
    let consumer = linked(&package);
    let second = "vendor/node_modules/.store/two/fixture-theme";
    install(&consumer, second);
    consumer.write(
        "renderer.tsx",
        &format!("import './{}/theme.css'; {RENDERER}", package.real),
    );
    assert_eq!(with_theme(&consumer, ""), ["renderer.tsx"]);

    let link = consumer.root().join(package.link);
    unlink_directory(&link);
    link_directory(
        &dunce::canonicalize(consumer.root().join(second)).unwrap(),
        &link,
    );
    let trace = Trace::default();
    assert_eq!(
        trace.in_scope(|| with_theme(&consumer, "")),
        [
            "renderer.tsx",
            "specs/home.mockup.tsx",
            "specs/label.stories.tsx"
        ]
    );
    let misses: Vec<_> = trace
        .spans()
        .into_iter()
        .filter(|span| span.name == "css.bundle")
        .map(|span| span.fields["cache"].clone())
        .collect();
    assert_eq!(misses, ["stamp-mismatch", "stamp-mismatch"]);
}
