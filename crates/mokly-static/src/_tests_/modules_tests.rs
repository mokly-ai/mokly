//! JavaScript grammar separates module requests from prose and computed expressions.

use mokly_model::output::artifact::File;

use crate::modules::{preview_calls_mock, validate};

fn files(script: &str) -> Vec<File> {
    vec![
        File {
            path: "mokly-viewer/client/shell.js".into(),
            bytes: script.as_bytes().to_vec().into(),
        },
        File {
            path: "mokly-viewer/client/a+b.js".into(),
            bytes: b"export const a = 1;".as_slice().into(),
        },
    ]
}

#[test]
fn validates_import_export_dynamic_and_decoded_specifiers() {
    for script in [
        "import './a+b.js';",
        "import(`./a+b.js`)",
        "export * from './a+b.js';",
        "export {a} from './a+b.js?x:y';",
        "import('./a\\x2bb.js');",
        "const s = `import './missing.js'`; const r = /import('x')/; import.meta.url; import(name);",
    ] {
        validate(&files(script)).unwrap();
    }
    for script in [
        "import './missing.js'",
        "export * from './missing.js'",
        "import('./missing.js')",
        "import(`./missing.js`)",
        "import 'https://foreign.invalid/a.js'",
        "const = syntax",
    ] {
        assert!(validate(&files(script)).is_err(), "{script}");
    }
}

#[test]
fn absolute_module_requests_resolve_from_the_site_root_and_syntax_names_position() {
    validate(&files("import '/mokly-viewer/client/a+b.js';")).unwrap();
    let error = validate(&files("\nconst = syntax")).unwrap_err();
    assert!(
        matches!(error, crate::error::Error::ModuleSyntax { path, line: 2, column: 7 } if path == "mokly-viewer/client/shell.js")
    );
}

#[test]
fn finds_mock_calls_inside_type_only_wrappers() {
    for (preview, expected) in [
        (
            r#"sb.mock(import("./session.ts") as Promise<unknown>);"#,
            true,
        ),
        (
            r#"sb.mock(import("./session.ts") satisfies Promise<unknown>);"#,
            true,
        ),
        (r#"sb.mock("./session.ts"!);"#, true),
        (r#"sb.mock(import("./session.ts" as string));"#, true),
        (r#"(sb as any).mock("./session.ts");"#, true),
        (r#"sb!.mock("./session.ts");"#, true),
        (r#"(sb.mock as any)("./session.ts");"#, true),
        (r#"(sb.mock satisfies Function)("./session.ts");"#, true),
        (r#"sb.mock!("./session.ts");"#, true),
        (
            r#"((sb as any).mock as any)(("./session.ts" as any)!);"#,
            true,
        ),
        (r#"(sb as any)[mock]("./session.ts");"#, true),
        (r#"(sb as any)["mock"]("./session.ts");"#, false),
        (r#"(other as any).mock("./session.ts");"#, false),
        (r#"(sb.unmock as any)("./session.ts");"#, false),
        (r#"sb.mock(name as string);"#, false),
        (r#"sb.mock(import(name as string));"#, false),
        (r#"(sb?.mock as any)("./session.ts");"#, false),
    ] {
        assert_eq!(preview_calls_mock(preview), expected, "{preview}");
    }
}

#[test]
fn finds_mock_calls_whose_module_name_joins_string_literals() {
    for (preview, expected) in [
        (r#"sb.mock("./ses" + "sion.ts");"#, true),
        (r#"sb.mock(import("./ses" + "sion.ts"));"#, true),
        (r#"sb.mock("./ses" + "sion" + ".ts");"#, true),
        (r#"sb.mock(import("./ses" + ("sion" + ".ts")));"#, true),
        (
            r#"sb.mock((("./ses" as string) + "sion.ts"!) as string);"#,
            true,
        ),
        (r#"sb.mock(name + ".ts");"#, false),
        (r#"sb.mock("./" + name);"#, false),
        (r#"sb.mock(import("./" + name + ".ts"));"#, false),
        (r#"sb.mock("./ses" + `sion.ts`);"#, false),
        (r#"sb.mock(`./ses` + "sion.ts");"#, false),
        (r#"sb.mock("./session" + 1.5);"#, false),
        (r#"sb.mock("./ses" - "sion.ts");"#, false),
    ] {
        assert_eq!(preview_calls_mock(preview), expected, "{preview}");
    }
}
