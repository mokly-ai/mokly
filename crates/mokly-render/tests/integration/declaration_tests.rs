//! Every declared component rule is checked in Rust before rendering.

use std::fs;

use mokly_catalogue::diagnostic::Code;
use mokly_catalogue::error::CatalogueError;

use super::support::Consumer;

#[test]
fn component_declarations_keep_typed_schema_prop_slot_control_and_element_errors() {
    let schema = "propSchema: {type:'object',additionalProperties:false,properties:{label:{type:'string'}}},";
    let consumer = Consumer::new();
    for (fields, code) in [
        ("", Code::ComponentSchema),
        (
            "propSchema: {type:'object',properties:{}},",
            Code::ComponentSchema,
        ),
        (
            "propSchema: {type:'object',additionalProperties:false,required:['label'],properties:{label:{type:'string'}}},",
            Code::ComponentProps,
        ),
        (
            "propSchema: {type:'object',additionalProperties:false,properties:{key:{type:'string'}}},",
            Code::ComponentSlots,
        ),
        (
            "propSchema: {type:'object',additionalProperties:false,properties:{__moklySource:{type:'string'}}},",
            Code::ComponentSlots,
        ),
        (
            "propSchema: {type:'object',additionalProperties:false,properties:{__moklyKey:{type:'string'}}},",
            Code::ComponentSlots,
        ),
        (
            "propSchema: {type:'object',additionalProperties:false,properties:{}},slots:['__moklyKey'],",
            Code::ComponentSlots,
        ),
        (
            "propSchema: {type:'object',additionalProperties:false,properties:{to:{type:'string'}}},element:'extra-chip',",
            Code::ComponentElement,
        ),
        (
            "propSchema: {type:'object',additionalProperties:false,properties:{}},element:'mokly-private',",
            Code::ComponentElement,
        ),
        (
            "propSchema: {type:'object',additionalProperties:false,properties:{}},slots:['children','children'],",
            Code::ComponentSlots,
        ),
        (
            "propSchema: {type:'object',additionalProperties:false,properties:{}},controls:{missing:{kind:'text'}},",
            Code::ComponentControls,
        ),
    ] {
        fs::write(consumer.root().join("specs/extra.mockup.ts"), format!("import {{defineComponent}} from '@mokly/mokly'; export default defineComponent({{title:'Extra',description:'',relatedDocs:[],render:()=>null,{fields}}});")).unwrap();
        let CatalogueError::Invalid { issues, .. } = consumer.prepare().unwrap_err() else {
            panic!("expected {code:?}")
        };
        assert!(issues.iter().any(|issue| issue.code == code), "{issues:?}");
    }
    fs::write(consumer.root().join("specs/extra.mockup.ts"), format!("import {{defineComponent}} from '@mokly/mokly'; export default defineComponent({{title:'Extra',description:'',relatedDocs:[],render:()=>null,{schema} props:{{label:'Saved'}},slots:['label'] }});")).unwrap();
    let CatalogueError::Invalid { issues, .. } = consumer.prepare().unwrap_err() else {
        panic!("slots")
    };
    assert!(
        issues
            .iter()
            .any(|issue| issue.code == Code::ComponentSlots)
    );
}

#[test]
fn component_stylesheets_resolve_from_the_component_part_base_folder() {
    let consumer = Consumer::new();
    consumer.write(
        "mokly.config.json",
        r#"{"parts":[{"dir":"package","roots":[{"dir":"specs"}],"renderer":"../renderer.tsx","postcss":"../postcss.mjs","stylesheets":[{"match":"**","stylesheets":["$componentStylesheets"]}]}]}"#,
    );
    consumer.write(
        "package/specs/extra.mockup.tsx",
        "import {defineComponent} from '@mokly/mokly'; export default defineComponent({title:'Extra',description:'',relatedDocs:[],propSchema:{type:'object',additionalProperties:false,properties:{}},props:{},stylesheets:['css/extra.css'],render:()=> <p>Extra</p>});",
    );
    consumer.write("package/css/extra.css", ".extra { color: teal; }");
    consumer.write("css/extra.css", ".extra { color: red; }");
    let generation = consumer.generation(consumer.prepare().unwrap());
    let rendered = generation.render("extra/index.mobile.html").unwrap();
    let html = String::from_utf8_lossy(&rendered.bytes);
    assert!(
        html.contains(r#"<link rel="stylesheet" href="../styles/package/css/extra.css">"#),
        "{html}"
    );
    assert!(!html.contains("styles/css/extra.css"), "{html}");
}
