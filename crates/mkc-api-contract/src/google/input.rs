//! Strict JSON inputs for Google sign-in.

use serde::{Deserialize, Deserializer};
use utoipa::ToSchema;

use crate::input::deserialize_present;

/// Share field declarations with an untagged struct variant that rejects positional arrays.
macro_rules! input_object {
    (
        $name:ident as $schema:ident {
            $(
                #[schema($($schema_field:tt)*)]
                $(#[serde($($serde_field:tt)*)])?
                $field:ident: $ty:ty
            ),+ $(,)?
        }
    ) => {
        #[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
        #[derive(ToSchema)]
        #[serde(rename_all = "camelCase", deny_unknown_fields)]
        #[schema(as = $schema)]
        pub struct $name {
            $(
                #[schema($($schema_field)*)]
                $(#[serde($($serde_field)*)])?
                pub $field: $ty,
            )+
        }

        impl<'de> Deserialize<'de> for $name {
            fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
                #[derive(Deserialize)]
                #[serde(untagged, rename_all_fields = "camelCase", deny_unknown_fields)]
                enum Body {
                    Object {
                        $($(#[serde($($serde_field)*)])? $field: $ty),+
                    },
                }

                let Body::Object { $($field),+ } = Body::deserialize(deserializer)?;
                Ok(Self { $($field),+ })
            }
        }
    };
}

input_object! {
    Start as GoogleStart {
        #[schema(nullable = false)]
        #[serde(default, deserialize_with = "deserialize_present")]
        return_to: Option<String>,
    }
}

input_object! {
    Callback as GoogleCallback {
        #[schema(min_length = 1, max_length = 1024)]
        code: String,
        #[schema(pattern = "^[a-f0-9]{64}$")]
        state: String,
        #[schema(pattern = "^[a-f0-9]{64}$")]
        code_verifier: String,
    }
}

#[cfg(test)]
#[path = "_tests_/input_tests.rs"]
mod input_tests;
