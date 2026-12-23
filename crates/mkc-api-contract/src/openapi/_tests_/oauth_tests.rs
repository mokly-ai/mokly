//! HTTP contract for OAuth app registration and approval.

#![allow(clippy::unwrap_used)]

use mkc_domain::oauth_clients::OAUTH_CLIENTS_JSON;
use serde_json::{Value, json};

use crate::test_support::response_validation::{document, validator_at};
use crate::views::oauth::{AuthorizationInput, OAuthDiscovery};

#[test]
fn built_in_clients_require_scope_on_approval() {
    let validator = validator_at("/components/schemas/AuthorizationInput");
    let clients: Vec<Value> = serde_json::from_str(OAUTH_CLIENTS_JSON).unwrap();
    for client in clients {
        let client_id = client["id"].as_str().unwrap();
        let mut body = json!({
            "client_id": client_id,
            "response_type": "code",
            "code_challenge": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
            "code_challenge_method": "S256"
        });
        assert!(
            !validator.is_valid(&body),
            "{client_id} accepted an approval without scope"
        );
        body["scope"] = json!("projects:read");
        assert!(
            validator.is_valid(&body),
            "{client_id} rejected an approval with scope"
        );
    }
}

#[test]
fn outside_client_can_omit_scope_and_name_a_resource_on_approval() {
    let body = json!({
        "client_id": "https://tool.example/client.json",
        "response_type": "code",
        "redirect_uri": "https://tool.example/callback",
        "code_challenge": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        "code_challenge_method": "S256",
        "resource": "https://api.example/mcp",
        "extension": true
    });
    assert!(validator_at("/components/schemas/AuthorizationInput").is_valid(&body));
    assert!(serde_json::from_value::<AuthorizationInput>(body).is_ok());
}

#[test]
fn discovery_advertises_registration_client_documents_and_issuer_identification() {
    let metadata = serde_json::to_value(OAuthDiscovery::new(
        "https://api.example",
        "https://app.example",
    ))
    .unwrap();
    assert_eq!(
        metadata["registration_endpoint"],
        "https://api.example/v1/oauth/register"
    );
    assert_eq!(metadata["client_id_metadata_document_supported"], true);
    assert_eq!(
        metadata["authorization_response_iss_parameter_supported"],
        true
    );
}

#[test]
fn outside_routes_document_public_metadata_and_session_only_client_lookup() {
    let paths = &document()["paths"];
    assert_eq!(
        paths["/.well-known/oauth-protected-resource/mcp"]["get"]["security"],
        json!([])
    );
    let register = &paths["/v1/oauth/register"]["post"];
    assert_eq!(register["security"], json!([]));
    assert_eq!(
        register["responses"]["201"]["content"]["application/json"]["schema"]["$ref"],
        "#/components/schemas/OAuthRegistrationView"
    );
    let client = &paths["/v1/oauth/client"]["get"];
    assert_eq!(client["operationId"], "getOAuthClient");
    assert!(client.get("security").is_none());
    for query in ["clientId", "redirectUri"] {
        assert!(
            client["parameters"]
                .as_array()
                .unwrap()
                .iter()
                .any(|parameter| {
                    parameter["in"] == "query"
                        && parameter["name"] == query
                        && parameter["required"] == true
                })
        );
    }
}
