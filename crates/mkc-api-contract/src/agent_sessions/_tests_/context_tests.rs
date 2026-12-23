//! The wire shape and the checks of the context of an agent message.

#![allow(clippy::unwrap_used)]

use serde_json::{Value, json};

use crate::agent_sessions::input::{
    CreateAgentBranch, CreateAgentBranchSession, SendAgentSessionMessage,
};
use crate::error::ApiError;
use crate::test_support::response_validation::validator_at;

use super::AgentMessageContext;

const KEY: &str = "00d5d3225cb53ba8b933b06075945591afafec4eb564fc906f47cad19c1cbf3f";

fn element() -> Value {
    json!({
        "branch": "feature/team",
        "frame": {"screenPath": "team/flow", "stepIndex": 2, "viewport": "mobile", "colorScheme": "light"},
        "screenTitle": "Team members",
        "selection": {
            "kind": "element",
            "element": {
                "screenPath": "team/flow", "stepIndex": 2, "viewport": "mobile", "colorScheme": "light",
                "owner": {"kind": "instance", "key": KEY, "copy": 0},
                "path": [0, 1, 0], "tag": "span", "id": null, "className": "member-name",
                "text": 4_294_967_295_u32
            },
            "component": {"path": "components/member", "title": "Member"}
        }
    })
}

fn checked(value: Value) -> Result<(), String> {
    let context: AgentMessageContext =
        serde_json::from_value(value).map_err(|error| error.to_string())?;
    context.validate().map_err(|error| match error {
        ApiError::ValidationFailed => "validation-failed".to_owned(),
        other => format!("{other:?}"),
    })
}

#[test]
fn each_kind_of_selection_passes_its_checks_and_its_schema_and_writes_the_same_json() {
    let instance = json!({
        "branch": "main",
        "frame": {"screenPath": "docs/guide", "colorScheme": "dark"},
        "screenTitle": "Guide",
        "selection": {"kind": "instance", "key": KEY, "component": {"path": "c/a", "title": "A"}}
    });
    let mut root = element();
    root["selection"]["element"]["owner"] = json!({"kind": "root"});
    root["selection"]["component"] = Value::Null;
    let mut none = instance.clone();
    none["selection"] = Value::Null;
    let validator = validator_at("/components/schemas/AgentMessageContext");
    for value in [element(), instance, root, none] {
        assert_eq!(checked(value.clone()), Ok(()), "{value}");
        assert!(validator.is_valid(&value), "{value}");
        let context: AgentMessageContext = serde_json::from_value(value.clone()).unwrap();
        assert_eq!(serde_json::to_value(&context).unwrap(), value);
    }
    for pointer in ["/selection", "/selection/element/owner"] {
        let mut extra = element();
        let object = extra.pointer_mut(pointer).unwrap().as_object_mut().unwrap();
        object.insert("names".to_owned(), json!(1));
        assert!(!validator.is_valid(&extra), "{pointer}");
    }
}

#[test]
fn a_context_that_breaks_a_rule_is_refused() {
    let control = "a\u{7}b".to_owned();
    let long = "x".repeat(1025);
    let edits: [(&str, Value); 17] = [
        ("/branch", json!("a..b")),
        ("/screenTitle", json!("")),
        ("/screenTitle", json!(long)),
        ("/frame/screenPath", json!(control)),
        ("/frame/stepIndex", json!(1_000_001)),
        ("/selection/component/title", json!("")),
        ("/selection/element/stepIndex", json!(1)),
        ("/selection/element/colorScheme", json!("dark")),
        ("/selection/element/screenPath", json!("team/other")),
        ("/selection/element/owner/key", json!(KEY.to_uppercase())),
        ("/selection/element/owner/copy", json!(-1)),
        ("/selection/element/path", json!([])),
        ("/selection/element/path", json!(vec![0; 1001])),
        ("/selection/element/path", json!([0, 1_000_001])),
        ("/selection/element/tag", json!("")),
        ("/selection/element/id", json!("")),
        ("/selection/element/className", json!(long)),
    ];
    for (pointer, replacement) in edits {
        let mut value = element();
        *value.pointer_mut(pointer).unwrap() = replacement;
        assert_eq!(
            checked(value),
            Err("validation-failed".to_owned()),
            "{pointer}"
        );
    }
    let mut page = element();
    page["frame"].as_object_mut().unwrap().remove("viewport");
    assert_eq!(checked(page), Err("validation-failed".to_owned()));
}

#[test]
fn an_unknown_field_or_a_wrong_type_is_refused_by_the_reader() {
    for (pointer, field) in [
        ("", "extra"),
        ("/frame", "zoom"),
        ("/selection", "names"),
        ("/selection/element", "label"),
        ("/selection/element/owner", "index"),
        ("/selection/component", "sourcePath"),
    ] {
        let mut value = element();
        value
            .pointer_mut(pointer)
            .unwrap()
            .as_object_mut()
            .unwrap()
            .insert(field.to_owned(), json!(1));
        let error = checked(value).unwrap_err();
        assert!(
            error.starts_with(&format!("unknown field `{field}`")),
            "{error}"
        );
    }
    let mut negative = element();
    negative["selection"]["element"]["text"] = json!(-1);
    assert!(checked(negative).is_err());
    for (pointer, field) in [
        ("", "selection"),
        ("/selection", "component"),
        ("/selection/element", "owner"),
        ("/selection/element", "id"),
        ("/selection/element", "className"),
    ] {
        let mut value = element();
        let object = value.pointer_mut(pointer).unwrap().as_object_mut().unwrap();
        object.remove(field);
        let error = checked(value).unwrap_err();
        assert!(
            error.starts_with(&format!("missing field `{field}`")),
            "{error}"
        );
    }
}

#[test]
fn each_message_body_takes_an_optional_context() {
    let with = |mut body: Value| {
        body["context"] = element();
        body
    };
    let create = json!({"startBranch": "main", "message": "Fix this"});
    let session = json!({"message": "Fix this"});
    let send = json!({"body": "Fix this"});
    let context = || Some(serde_json::from_value(element()).unwrap());
    let read = |body: Value| {
        serde_json::from_value::<CreateAgentBranch>(body)
            .unwrap()
            .context
    };
    assert_eq!(read(create.clone()), None);
    assert_eq!(read(with(create)), context());
    let read = |body: Value| {
        serde_json::from_value::<CreateAgentBranchSession>(body)
            .unwrap()
            .context
    };
    assert_eq!(read(session.clone()), None);
    assert_eq!(read(with(session)), context());
    let read = |body: Value| {
        serde_json::from_value::<SendAgentSessionMessage>(body)
            .unwrap()
            .context
    };
    assert_eq!(read(send.clone()), None);
    assert!(
        serde_json::from_value::<SendAgentSessionMessage>(json!({"body": "Fix", "context": null}))
            .is_err()
    );
    assert_eq!(read(with(send)), context());
}
