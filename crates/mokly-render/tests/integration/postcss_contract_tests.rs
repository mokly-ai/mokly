//! PostCSS provenance and empty directory reports reach the graph boundary, and each
//! stylesheet root transforms with the PostCSS module of its owner part.

use std::fs;

use mokly_catalogue::error::CatalogueError;
use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGeneration;
use mokly_model::runtime_diagnostic::RuntimeCode;

use super::support::Consumer;

/// Two parts, each with a renderer, a PostCSS module, and its own stylesheet rules.
/// The first part also names `second/shared.css`, which lies in the setup folder of
/// the second part only. The second part names that file too, and it names
/// `first/specs/theme.css`, which lies in the root of the first part.
const PARTS: &str = r#"{"colorSchemes":["light"],"parts":[{"dir":"first","roots":[{"dir":"specs"}],"renderer":"renderer.tsx","postcss":"postcss.mjs","stylesheets":[{"match":"**","stylesheets":["first.css","../second/shared.css"]}]},{"dir":"second","roots":[{"dir":"specs"}],"renderer":"renderer.tsx","postcss":"postcss.mjs","stylesheets":[{"match":"**","stylesheets":["second.css","shared.css","../first/specs/theme.css"]}]}]}"#;

/// A stylesheet whose declaration the PostCSS module of a part marks with that part.
const MARKED: &str = ".marked { --part: PART; }\n";

/// The PostCSS module of a part, which writes the part into each `PART` value.
fn module(part: &str) -> String {
    format!(
        "export default {{plugins:[{{postcssPlugin:'fixture-part',Declaration(declaration){{if(declaration.value==='PART')declaration.value='{part}';}}}}]}};"
    )
}

/// The two parts. Each part has a renderer, a screen, a stories file, and the
/// preview of its default Storybook folder, and each of them imports a stylesheet.
fn two_parts() -> Consumer {
    let consumer = Consumer::new();
    consumer.write("mokly.config.json", PARTS);
    for (part, screen, title) in [("first", "home", "Home"), ("second", "away", "Away")] {
        consumer.write(&format!("{part}/postcss.mjs"), &module(part));
        consumer.write(
            &format!("{part}/renderer.tsx"),
            "import './frame.css'; export default ({node}) => <main>{node}</main>;",
        );
        consumer.write(
            &format!("{part}/specs/{screen}.mockup.tsx"),
            &format!(
                "import './{screen}.css'; import {{defineScreen}} from '@mokly/mokly'; export default defineScreen({{title:'{title}',description:'',relatedDocs:[],props:{{}},render:()=> <p>{title}</p>}});"
            ),
        );
        consumer.write(
            &format!("{part}/specs/{part}.stories.tsx"),
            &format!(
                "import './{part}-story.css'; export default {{ render: () => <p>Story</p> }}; export const Primary = {{}};"
            ),
        );
        consumer.write(
            &format!("{part}/.storybook/preview.tsx"),
            "import './preview.css'; export default {};",
        );
        for stylesheet in [
            "frame.css",
            &format!("{part}.css"),
            &format!("specs/{screen}.css"),
            &format!("specs/{part}-story.css"),
            ".storybook/preview.css",
        ] {
            consumer.write(&format!("{part}/{stylesheet}"), MARKED);
        }
    }
    consumer.write("second/shared.css", MARKED);
    consumer.write("first/specs/theme.css", MARKED);
    consumer
}

/// The parts whose PostCSS module transformed the stylesheet at `route`.
fn transformed_by(generation: &dyn RenderGeneration, route: &str) -> Vec<&'static str> {
    let css = String::from_utf8(generation.resource(route).unwrap().unwrap()).unwrap();
    ["first", "second"]
        .into_iter()
        .filter(|part| css.contains(&format!("--part: {part}")))
        .collect()
}

#[test]
fn two_parts_transform_their_own_module_roots_and_configured_stylesheets() {
    let consumer = two_parts();
    let generation = consumer.generation(consumer.prepare().unwrap());
    for part in ["first", "second"] {
        let screen = if part == "first" { "home" } else { "away" };
        for route in [
            format!("styles/{part}/{part}.css"),
            format!("styles/{part}/specs/{screen}.mockup.tsx.css"),
            format!("styles/{part}/specs/{part}.stories.tsx.css"),
            format!("styles/{part}/renderer.tsx.css"),
            format!("styles/{part}/dot-storybook/preview.tsx.css"),
        ] {
            assert_eq!(
                transformed_by(generation.as_ref(), &route),
                [part],
                "{route}"
            );
        }
    }
}

#[test]
fn a_stylesheet_that_both_parts_name_takes_the_part_whose_setup_folder_holds_it() {
    let consumer = two_parts();
    let generation = consumer.generation(consumer.prepare().unwrap());
    assert_eq!(
        transformed_by(generation.as_ref(), "styles/second/shared.css"),
        ["second"]
    );
}

#[test]
fn a_stylesheet_that_only_the_second_part_names_takes_it_also_in_a_root_of_the_first() {
    let consumer = two_parts();
    let generation = consumer.generation(consumer.prepare().unwrap());
    assert_eq!(
        transformed_by(generation.as_ref(), "styles/first/specs/theme.css"),
        ["second"]
    );
}

#[test]
fn a_module_that_fails_to_load_names_the_postcss_setting_of_its_part() {
    let consumer = two_parts();
    consumer.write(
        "second/postcss.mjs",
        "throw new Error('second exploded'); export default {};",
    );
    let Err(CatalogueError::Runtime { source }) = consumer.prepare() else {
        panic!("expected a failed PostCSS module")
    };
    assert_eq!(source.code, RuntimeCode::Configuration);
    assert_eq!(
        source.message,
        "could not load parts[1].postcss module second/postcss.mjs: second exploded; default-export an object with plugins"
    );
}

#[test]
fn directory_reports_keep_empty_watches_and_public_denials_name_the_plugin() {
    let consumer = Consumer::new();
    fs::remove_dir_all(consumer.root().join("specs")).unwrap();
    fs::create_dir(consumer.root().join("specs")).unwrap();
    fs::create_dir(consumer.root().join("inputs")).unwrap();
    fs::create_dir(consumer.root().join("empty")).unwrap();
    fs::write(consumer.root().join("inputs/plain.txt"), "private").unwrap();
    fs::write(consumer.root().join("main.css"), "p {color:red}").unwrap();
    fs::write(
        consumer.root().join("mokly.config.json"),
        r#"{"postcss":"postcss.mjs","stylesheets":[{"match":"**","stylesheets":["main.css"]}]}"#,
    )
    .unwrap();
    fs::write(consumer.root().join("postcss.mjs"), r#"import {fileURLToPath} from 'node:url';
export default {plugins:[{postcssPlugin:'fixture-inputs',Once(root,{result}){for(const dir of ['inputs','empty']) result.messages.push({type:'dir-dependency',plugin:'fixture-inputs',dir:fileURLToPath(new URL('./'+dir,import.meta.url)),glob:'**/*.txt'});}}]};"#).unwrap();
    fs::write(
        consumer.root().join("specs/home.screen.html"),
        "---\ntitle: Home\n---\n<a href=\"../../inputs/plain.txt\">Private</a>",
    )
    .unwrap();
    let generation = consumer.generation(consumer.prepare().unwrap());
    let watches = generation.stylesheet_directories();
    assert_eq!(watches.len(), 2);
    assert!(
        watches
            .iter()
            .any(|watch| watch.path == "empty" && watch.glob == "**/*.txt")
    );
    assert!(
        watches
            .iter()
            .all(|watch| watch.origin.plugin == "fixture-inputs"
                && watch.origin.stylesheet == "main.css")
    );
    let GraphError::Attempt { failures, .. } =
        generation.render("home/index.mobile.html").unwrap_err()
    else {
        panic!("expected closure failure")
    };
    let GraphError::Invalid { message, .. } = &failures[0] else {
        panic!("expected policy failure")
    };
    assert_eq!(
        message,
        "document links and resources are invalid:\n- home/index.mobile.html: protected target ../../inputs/plain.txt: PostCSS plugin fixture-inputs reported it as a dependency of main.css; exclude it from the plugin's sources (Tailwind: @source not \"./inputs/plain.txt\" or source(none) with explicit @source)"
    );
}
