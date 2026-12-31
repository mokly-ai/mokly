//! Typed round trips for the complete method inventory.

use serde_json::{Value, json};

use crate::client_origins::Origins;
use crate::compiled_fixture::compiled;
use crate::live_bundle::LivePartResult;
use crate::methods::{Call, Hello};
use crate::wire::{MethodResult, Request, Response};

#[test]
fn every_method_and_result_round_trips() {
    let render = json!({"generation":"g","handle":"specs/button.tsx#Button","entry":{"path":"button","title":"Button"},"props":{"label":"Save"},"viewport":"mobile","colorScheme":"light"});
    let mut component = render.clone();
    component["slots"] = json!({"children":{"kind":"placeholder","token":"token"}});
    component["ignoreScope"] = json!("enabled");
    let mut story = render.clone();
    story.as_object_mut().unwrap().remove("handle");
    story.as_object_mut().unwrap().remove("entry");
    story["storyId"] = json!("specs/button.stories.tsx#Primary");
    let fragment = json!({
        "html":"<button>Save</button>",
        "styles":[{"css":"button{color:red}","owners":[]}],
        "markers":[],
        "resources":[],

        "instances":[],
        "slots":[]
    });
    for (method, params, result) in [
        ("hello", json!({}), json!({"version":"fixture-version"})),
        (
            "bundle",
            json!({"entryFiles":[],"storiesFiles":[],"moduleResolution":{},"sourceRoot":"/checkout","configurationDirectory":".","repositoryRoots":[]}),
            json!({"generation":"g","compiled":compiled("g"),"modules":[{"path":"specs/a.tsx","imports":["ui/button.tsx"]}],"reused":false}),
        ),
        (
            "bundleLive",
            json!({"generation":"g","parts":[0,2,1]}),
            json!({"parts":[
                {"part":0,"status":"compiled","files":[{"name":"view-X.js","text":"export const start = () => {}"}],"modules":{"entry.tsx#Screen":"view-X.js"},"unavailable":{}},
                {"part":2,"status":"unsupported","diagnostic":"no browser compiler"},
                {"part":1,"status":"failed","diagnostic":"entry.tsx: cannot bundle module"},
            ]}),
        ),
        (
            "describe",
            json!({"generation":"g"}),
            json!({"screens":[],"pages":[],"useCases":[],"folders":[],"components":[],"stories":[]}),
        ),
        ("renderScreen", render, fragment.clone()),
        ("renderComponent", component, fragment.clone()),
        ("renderStory", story, fragment),
        (
            "renderPage",
            json!({"generation":"g","handle":"specs/page.ts#Page"}),
            json!({"html":"<!doctype html><html></html>","resources":[]}),
        ),
        (
            "processCss",
            json!({"context":"css","sourceRoot":"/repo","moduleResolution":{},"repositoryRoots":[],"postcss":"postcss.cjs","sourcePath":"ui/a.css","text":""}),
            json!({"text":"","dependencies":[{"kind":"directory","path":"ui"}]}),
        ),
        (
            "cssModules",
            json!({"generation":"g","classMaps":{"ui/a.module.css":{"button":"button-hash"}}}),
            Value::Null,
        ),
        (
            "bindings",
            json!({"generation":"g","entries":{"entry#default":{"path":"entry","title":"Entry"}}}),
            Value::Null,
        ),
        (
            "prepareContext",
            json!({"context":"css","postcss":"postcss.cjs","sourceRoot":"/repo","repositoryRoots":[],"moduleResolution":{}}),
            Value::Null,
        ),
        ("disposeContext", json!({"context":"css"}), Value::Null),
        ("dispose", json!({"generation":"g"}), Value::Null),
        ("shutdown", json!({}), Value::Null),
    ] {
        let value = json!({"id":12,"method":method,"params":params});
        let request: Request = serde_json::from_value(value).unwrap();
        let encoded = serde_json::to_value(&request).unwrap();
        assert_eq!(encoded["method"], method);
        let _: Call =
            serde_json::from_value(json!({"method":method,"params":encoded["params"]})).unwrap();
        let response: Response =
            serde_json::from_str(&json!({"id":12,"result":result}).to_string()).unwrap();
        response
            .decode_result(&request, &Origins::default())
            .unwrap();
    }
}

#[test]
fn bundle_live_keeps_the_source_diagnostic_of_a_static_definition() {
    let request: Request = serde_json::from_value(
        json!({"id":1,"method":"bundleLive","params":{"generation":"g","parts":[0]}}),
    )
    .unwrap();
    let diagnostic = "entry.tsx:1:22: browser compile cannot import Node built-in node:fs";
    let response: Response = serde_json::from_str(
        &json!({"id":1,"result":{"parts":[{
            "part":0,"status":"compiled","files":[],"modules":{},"unavailable":{"entry.tsx#Screen":diagnostic}
        }]}})
        .to_string(),
    )
    .unwrap();
    let MethodResult::BundleLive(result) = response
        .decode_result(&request, &Origins::default())
        .unwrap()
    else {
        panic!()
    };
    assert_eq!(result.parts.len(), 1);
    let LivePartResult::Compiled { unavailable, .. } = &result.parts[0] else {
        panic!()
    };
    assert_eq!(unavailable.len(), 1);
    assert_eq!(
        unavailable.get("entry.tsx#Screen").map(String::as_str),
        Some(diagnostic)
    );
}

#[test]
fn authoring_metadata_is_preserved_until_catalogue_validation() {
    let result = json!({"screens":[],"pages":[],"useCases":[],"folders":[],"components":[{"handle":"ui/button.tsx#Button","controls":{"tone":{"kind":"select","options":[]}},"movedFrom":"old/button","variants":[],"props":{},"slots":[],"tags":[]}],"stories":[]});
    let request: Request =
        serde_json::from_value(json!({"id":1,"method":"describe","params":{"generation":"g"}}))
            .unwrap();
    let response: Response =
        serde_json::from_str(&json!({"id":1,"result":result}).to_string()).unwrap();
    let MethodResult::Definitions(definitions) = response
        .decode_result(&request, &Origins::default())
        .unwrap()
    else {
        panic!()
    };
    assert_eq!(
        definitions.components[0]
            .metadata
            .moved_from
            .as_deref()
            .unwrap(),
        "old/button"
    );
    assert!(
        definitions.components[0]
            .controls
            .as_ref()
            .unwrap()
            .contains_key("tone")
    );
}

#[test]
fn duplicate_result_fields_keep_the_last_payload_value() {
    let request = Request {
        id: 1,
        quiet: false,
        call: Call::Hello(Hello::default()),
    };
    let response: Response =
        serde_json::from_str(r#"{"id":1,"result":{"version":"first","version":"last"}}"#).unwrap();
    let decoded = response.decode_result(&request, &Origins::default());
    assert!(
        decoded.is_ok(),
        "legacy last-key result rejected: {decoded:?}"
    );
    let MethodResult::Hello(hello) = decoded.unwrap() else {
        panic!("hello selected another result");
    };
    assert_eq!(hello.version, "last");
}
