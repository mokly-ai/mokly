//! The presence identity read and published by the WebSocket route.

use futures_util::SinkExt;
use mkc_store_interface::store::Callback;
use serde_json::json;
use tungstenite::Message;
use uuid::{Uuid, Version};

use super::fixtures::{MEMBER, MEMBER_TOKEN, PUBLIC};
use super::harness::{Harness, receive_json};

#[tokio::test]
async fn presence_uses_the_account_name_at_open_without_exposing_the_default_email() {
    let Some(app) = Harness::start() else {
        return;
    };
    let (mut first, empty) = app.open_with_presence(PUBLIC, MEMBER_TOKEN).await;
    assert_eq!(empty, json!({"type": "presence", "participants": []}));

    let (_second, before) = app.open_with_presence(PUBLIC, MEMBER_TOKEN).await;
    let original = &before["participants"][0];
    let connection: Uuid = serde_json::from_value(original["connection"].clone()).unwrap();
    assert_eq!(connection.get_version(), Some(Version::Random));
    assert_eq!(
        before,
        json!({"type": "presence", "participants": [{
            "connection": connection,
            "user": MEMBER,
            "kind": "person",
            "name": "member",
            "location": null,
            "view": null,
            "selection": null
        }]}),
    );

    let second = receive_json(&mut first).await;
    assert_eq!(second["type"], "join");
    assert_eq!(second["participant"]["name"], "member");

    app.store
        .transaction(&mut Callback(&mut |queries| {
            let mut user = queries.user(MEMBER)?.unwrap();
            user.name = "Reader @ QA".into();
            queries.save_user(&user)
        }))
        .unwrap();
    let (mut third, after) = app.open_with_presence(PUBLIC, MEMBER_TOKEN).await;
    assert_eq!(
        after,
        json!({"type": "presence", "participants": [original, second["participant"]]}),
    );
    let renamed = receive_json(&mut first).await;
    assert_eq!(renamed["type"], "join");
    assert_eq!(renamed["participant"]["name"], "Reader @ QA");

    let location = json!({"type": "location", "location": null, "connection": connection});
    third
        .send(Message::Text(location.to_string().into()))
        .await
        .unwrap();
    assert_eq!(
        receive_json(&mut first).await,
        json!({"type": "location", "location": null, "connection": renamed["participant"]["connection"]}),
    );
}
