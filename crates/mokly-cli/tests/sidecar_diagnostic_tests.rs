//! Complete terminal lines preserve typed consumer failures and source attribution.

use std::fs;
use std::path::Path;
use std::process::Output;

mod diagnostic_support;
#[path = "process_support/parallel.rs"]
mod parallel;

use diagnostic_support::fixture::{Fixture, fixture, write};

#[path = "process_support/progress.rs"]
mod progress;

use progress::{RENDERING, masked_stdout};

fn run(root: &Fixture, cwd: &Path) -> Output {
    root.command()
        .args(["build", "--strict", "--no-changes", "--sidecars", "1"])
        .current_dir(cwd)
        .env_remove("MOKLY_SIDECAR_TIMEOUT_MS")
        .output()
        .unwrap()
}
fn failure(root: &Fixture, expected: &str) {
    let output = run(root, root.path());
    assert_eq!(output.status.code(), Some(1));
    assert_eq!(masked_stdout(&output.stdout), RENDERING);
    assert_eq!(String::from_utf8(output.stderr).unwrap(), expected);
}

#[test]
fn postcss_failures_use_exact_catalogued_codes_and_logical_paths() {
    let cases = [
        (
            "throw new Error('configuration exploded'); export default {};",
            "[mokly/config-invalid] could not load postcss module postcss.mjs: configuration exploded; default-export an object with plugins\n",
        ),
        (
            "export default null;",
            "[mokly/config-invalid] could not load postcss module postcss.mjs: invalid default export; default-export an object with plugins\n",
        ),
        (
            "export default {unknown: true};",
            "[mokly/config-invalid] postcss configuration has unsupported key: unknown; only plugins and map are supported\n",
        ),
        (
            "export default {};",
            "[mokly/config-invalid] postcss plugins must be an array of plugin instances or an object mapping package names to option objects\n",
        ),
        (
            "export default {plugins:[{postcssPlugin:'broken-plugin',Once(){throw new Error('plugin exploded')}}]};",
            "[mokly/build-invalid] PostCSS plugin broken-plugin failed for styles/input.css: plugin exploded; fix the plugin configuration or stylesheet\n",
        ),
        (
            "export default {plugins:[{postcssPlugin:'bad-dependency',Once(root,{result}){result.messages.push({type:'dependency',plugin:'bad-dependency',file:42})}}]};",
            "[mokly/build-invalid] PostCSS plugin bad-dependency reported an invalid dependency for styles/input.css; report a file or directory path and optional glob\n",
        ),
        (
            "export default {plugins:[{postcssPlugin:'missing-dependency',Once(root,{result}){result.messages.push({type:'dependency',plugin:'missing-dependency',file:'missing.txt'})}}]};",
            "[mokly/build-invalid] PostCSS plugin missing-dependency reported a missing dependency for styles/input.css: styles/missing.txt; make it a regular file or correct the plugin\n",
        ),
        (
            "export default {plugins:[{postcssPlugin:'async-plugin',async Once(){throw new Error('async exploded')}}]};",
            "[mokly/build-invalid] PostCSS plugin async-plugin failed for styles/input.css: async exploded; fix the plugin configuration or stylesheet\n",
        ),
        (
            "export default {plugins:[{postcssPlugin:'prepared-plugin',prepare(){return {Once(){throw new Error('prepared exploded')}}}}]};",
            "[mokly/build-invalid] PostCSS plugin prepared-plugin failed for styles/input.css: prepared exploded; fix the plugin configuration or stylesheet\n",
        ),
        (
            "export default {plugins:[{postcssPlugin:'syntax-plugin',Once(root){throw root.error('invalid colour')}}]};",
            "[mokly/build-invalid] PostCSS plugin syntax-plugin failed for styles/input.css:1:1: invalid colour; fix the plugin configuration or stylesheet\n",
        ),
        (
            "export default {plugins:[{postcssPlugin:'async-syntax',async Once(root){throw root.error('invalid colour')}}]};",
            "[mokly/build-invalid] PostCSS plugin async-syntax failed for styles/input.css:1:1: invalid colour; fix the plugin configuration or stylesheet\n",
        ),
        (
            "export default {plugins:[3]};",
            "[mokly/config-invalid] postcss plugins[0] is not a PostCSS 8 plugin: 3 is not a PostCSS plugin; use a plugin instance, creator, function or object with a postcss factory\n",
        ),
        (
            "export default {plugins:{unused:null}};",
            "[mokly/config-invalid] postcss plugins[unused] must be a plain option object\n",
        ),
        (
            "export default {plugins:{'./throwing-plugin.cjs':{}}};",
            "[mokly/config-invalid] could not load PostCSS plugin ./throwing-plugin.cjs from postcss.mjs: factory exploded; install and configure it in the consumer repository\n",
        ),
    ];
    let cases = cases.map(|case| (case.0.to_owned(), case));
    parallel::each(cases, |(module, expected)| {
        let root = fixture();
        write(
            root.path(),
            "mokly.config.json",
            r#"{"postcss":"postcss.mjs","stylesheets":[{"match":"**","stylesheets":["styles/input.css"]}]}"#,
        );
        write(root.path(), "postcss.mjs", module);
        write(
            root.path(),
            "throwing-plugin.cjs",
            "module.exports = () => { throw new Error('factory exploded'); };",
        );
        write(root.path(), "styles/input.css", "p {color:red}");
        write(
            root.path(),
            "specs/a.screen.html",
            "---\ntitle: A\n---\n<p>A</p>",
        );
        failure(&root, expected);
    });
}

#[test]
fn javascript_diagnostics_keep_module_exports_and_exact_variant_text() {
    let root = fixture();
    for (field, expected) in [
        (
            "path:'forbidden'",
            "[mokly/build-invalid] specs/item.mockup.ts export widget (final/one): [mokly/invalid-field] unknown field path\n",
        ),
        (
            "variants:[]",
            "[mokly/build-invalid] specs/item.mockup.ts export widget (final/one): [mokly/invalid-variants] a variant cannot declare variants\n",
        ),
    ] {
        write(
            root.path(),
            "specs/item.mockup.ts",
            &format!(
                "import {{defineComponent}} from '@mokly/mokly'; export const widget=defineComponent({{path:'final',title:'Widget',description:'',propSchema:{{type:'object',additionalProperties:false,properties:{{}}}},props:{{}},render:()=>null,variants:[{{slug:'one',title:'One',props:{{}},{field}}}]}});"
            ),
        );
        failure(&root, expected);
    }
    write(
        root.path(),
        "specs/item.mockup.ts",
        "import {definePage} from '@mokly/mokly'; export default definePage({title:'Page',description:'',render:()=> '<!doctype html><html><head><title>Page</title></head><body><main>{{name}}</main></body></html>'});",
    );
    failure(
        &root,
        "[mokly/build-invalid] specs/item.mockup.ts export default: [mokly/html-props] undeclared prop reference name\n",
    );
    write(
        root.path(),
        "specs/item.mockup.ts",
        "import {defineScreen} from '@mokly/mokly'; export const values=[defineScreen({title:'A',description:'',props:{},render:()=> 'A'})];",
    );
    failure(
        &root,
        "[mokly/build-invalid] [mokly/array-export] specs/item.mockup.ts export values: export values is an array; export one definition per export\n[mokly/build-invalid] [mokly/empty-module] specs/item.mockup.ts exports no Mokly definition\n",
    );
}

#[test]
fn bundle_and_render_failures_have_no_internal_wrapper_text() {
    let root = fixture();
    write(
        root.path(),
        "specs/item.mockup.ts",
        "throw new Error('evaluation exploded'); export const data=1;",
    );
    failure(
        &root,
        "[mokly/build-invalid] specs/item.mockup.ts: evaluation exploded\n",
    );
    write(
        root.path(),
        "specs/item.mockup.ts",
        "import {defineScreen} from '@mokly/mokly'; export default defineScreen({title:'A',description:'',props:{},render:()=> {throw new Error('render exploded')}});",
    );
    failure(
        &root,
        "[mokly/build-invalid] specs/item.mockup.ts export default (desktop, light): render exploded\n[mokly/build-invalid] specs/item.mockup.ts export default (mobile, light): render exploded\n",
    );
}

#[test]
fn a_module_that_throws_keeps_the_configuration_warnings() {
    let root = fixture();
    write(
        root.path(),
        "mokly.config.json",
        r#"{"stylesheets":[{"match":"@(home|other)/**","stylesheets":[]}]}"#,
    );
    write(
        root.path(),
        "specs/item.mockup.ts",
        "throw new Error('evaluation exploded'); export const data=1;",
    );
    failure(
        &root,
        "[mokly/warning] configuration \"mokly.config.json\": stylesheet match \"@(home|other)/**\" uses unsupported extglob syntax. Use brace alternatives such as \"{a,b}\" instead.\n[mokly/build-invalid] specs/item.mockup.ts: evaluation exploded\n",
    );
}

#[test]
fn sidecars_start_in_the_resolved_repository_from_a_nested_invocation() {
    let root = fixture();
    fs::create_dir(root.path().join("nested")).unwrap();
    let expected = serde_json::to_string(&dunce::canonicalize(root.path()).unwrap()).unwrap();
    write(
        root.path(),
        "specs/item.mockup.ts",
        &format!(
            "import {{definePage}} from '@mokly/mokly'; export default definePage({{title:'Page',description:'',render:()=> {{if(process.cwd()!=={expected}) throw new Error('wrong working directory'); return '<!doctype html><html><head><title>Page</title></head><body>Page</body></html>';}}}});"
        ),
    );
    let output = run(&root, &root.path().join("nested"));
    assert_eq!(
        output.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(output.stderr.is_empty());
}

#[test]
fn plugin_attribution_preserves_the_original_prepare_receiver() {
    let root = fixture();
    write(
        root.path(),
        "mokly.config.json",
        r#"{"postcss":"postcss.mjs","stylesheets":[{"match":"**","stylesheets":["style.css"]}]}"#,
    );
    write(
        root.path(),
        "postcss.mjs",
        "const plugin={postcssPlugin:'receiver',count:0,prepare(){this.count++;return {Once(){if(plugin.count!==1) throw new Error('plugin receiver changed')}}}}; export default {plugins:[plugin]};",
    );
    write(root.path(), "style.css", "p {color:red}");
    write(
        root.path(),
        "specs/a.screen.html",
        "---\ntitle: A\n---\n<p>A</p>",
    );
    let output = run(&root, root.path());
    assert_eq!(
        output.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(output.stderr.is_empty());
}

#[cfg(unix)]
#[test]
fn reexported_definitions_with_a_colon_source_report_one_exact_issue() {
    let root = fixture();
    write(
        root.path(),
        "mokly.config.json",
        r#"{"roots":[{"dir":"specs","files":["entry.mockup.ts"]}]}"#,
    );
    write(
        root.path(),
        "specs/entry.mockup.ts",
        "export {one,two} from './helper:page';",
    );
    write(
        root.path(),
        "specs/helper:page.ts",
        "import {defineScreen} from '@mokly/mokly'; export const one=defineScreen({slug:'one',title:'One',description:'',props:{},render:()=> 'One'}); export const two=defineScreen({slug:'two',title:'Two',description:'',props:{},render:()=> 'Two'});",
    );
    failure(
        &root,
        "[mokly/build-invalid] [mokly/invalid-source-path] specs/helper:page.ts: the path has a backslash or a colon; rename the file or its directory\n",
    );
}
