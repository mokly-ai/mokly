//! A later root drops a plain stylesheet that an earlier root delivered under another
//! name of the same file.

use super::support::{Consumer, link_directory, unlink_directory};

const THEME: &str = ".theme {color: teal}";

/// A package with one stylesheet, its real folder, and the folder of the link to it.
struct Package {
    real: &'static str,
    link: &'static str,
}

/// A workspace package, and an installed package in the store of its package manager.
const PACKAGES: [Package; 2] = [
    Package {
        real: "packages/fixture-theme",
        link: "vendor/node_modules/fixture-theme",
    },
    Package {
        real: "vendor/node_modules/.store/one/fixture-theme",
        link: "vendor/node_modules/fixture-theme",
    },
];

fn linked(package: &Package) -> Consumer {
    let consumer = Consumer::single();
    std::fs::remove_dir_all(consumer.root().join("specs")).unwrap();
    consumer.write(
        "mokly.config.json",
        r#"{"colorSchemes":["light"],"roots":[{"dir":"specs"}],"renderer":"renderer.tsx",
            "moduleResolution":{"packageRoots":["vendor"]}}"#,
    );
    consumer.write("vendor/package.json", r#"{"name":"vendor"}"#);
    consumer.write(
        &format!("{}/package.json", package.real),
        r#"{"name":"fixture-theme"}"#,
    );
    consumer.write(&format!("{}/theme.css", package.real), THEME);
    let link = consumer.root().join(package.link);
    std::fs::create_dir_all(link.parent().unwrap()).unwrap();
    link_directory(
        &dunce::canonicalize(consumer.root().join(package.real)).unwrap(),
        &link,
    );
    consumer.write(
        "renderer.tsx",
        "export default ({node}) => <main>{node}</main>;",
    );
    consumer.write(
        "specs/home.mockup.tsx",
        "import {defineScreen} from '@mokly/mokly'; import './home.css'; \
         export default defineScreen({title:'Home',description:'',props:{},render:()=> <p>Home</p>});",
    );
    consumer.write("specs/home.css", ".home {color: navy}");
    consumer.write(
        "specs/label.stories.tsx",
        "import './label.css'; export default { render: () => <p>Label</p> }; \
         export const Primary = {};",
    );
    consumer.write("specs/label.css", ".label {color: navy}");
    consumer
}

/// The delivered roots, each with whether its stylesheet has the rule of the package.
fn delivered(consumer: &Consumer) -> Vec<(&'static str, bool)> {
    let generation = consumer.generation(consumer.prepare().unwrap());
    [
        "renderer.tsx",
        "dot-storybook/preview.tsx",
        "specs/home.mockup.tsx",
        "specs/label.stories.tsx",
    ]
    .into_iter()
    .filter_map(|root| {
        let css = generation
            .resource(&format!("styles/{root}.css"))
            .unwrap()?;
        Some((root, str::from_utf8(&css).unwrap().contains(".theme")))
    })
    .collect()
}

/// The delivered roots whose stylesheet has the rule of the package.
fn with_theme(consumer: &Consumer) -> Vec<&'static str> {
    delivered(consumer)
        .into_iter()
        .filter_map(|(root, theme)| theme.then_some(root))
        .collect()
}

#[test]
fn a_nested_import_of_a_linked_file_drops_when_javascript_delivered_it() {
    for package in PACKAGES {
        let consumer = linked(&package);
        consumer.write(
            ".storybook/preview.tsx",
            "import 'fixture-theme/theme.css'; export default {};",
        );
        for name in ["home", "label"] {
            consumer.write(
                &format!("specs/{name}.css"),
                &format!("@import 'fixture-theme/theme.css'; .{name} {{color: navy}}"),
            );
        }
        assert_eq!(
            delivered(&consumer),
            [
                ("dot-storybook/preview.tsx", true),
                ("specs/home.mockup.tsx", true),
                ("specs/label.stories.tsx", false),
            ],
            "preview: {}",
            package.real
        );
        consumer.write(
            "renderer.tsx",
            "import 'fixture-theme/theme.css'; export default ({node}) => <main>{node}</main>;",
        );
        assert_eq!(with_theme(&consumer), ["renderer.tsx"], "{}", package.real);
    }
}

/// The two versions have equal bytes, so the stylesheet of the renderer comes from its
/// cached record, which was made under the first link target.
#[test]
fn a_changed_link_target_with_equal_bytes_keeps_the_file_in_one_root() {
    let [_, package] = PACKAGES;
    let consumer = linked(&package);
    let import = "import 'fixture-theme/theme.css';";
    consumer.write(
        "renderer.tsx",
        &format!("{import} export default ({{node}}) => <main>{{node}}</main>;"),
    );
    consumer.write(
        "specs/home.css",
        "@import 'fixture-theme/theme.css'; .home {color: navy}",
    );
    assert_eq!(with_theme(&consumer), ["renderer.tsx"]);

    let second = "vendor/node_modules/.store/two/fixture-theme";
    consumer.write(
        &format!("{second}/package.json"),
        r#"{"name":"fixture-theme"}"#,
    );
    consumer.write(&format!("{second}/theme.css"), THEME);
    let link = consumer.root().join(package.link);
    unlink_directory(&link);
    link_directory(
        &dunce::canonicalize(consumer.root().join(second)).unwrap(),
        &link,
    );
    assert_eq!(with_theme(&consumer), ["renderer.tsx"]);
}
