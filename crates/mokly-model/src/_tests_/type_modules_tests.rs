//! Large integer mappings and transitive module generation.

use ts_rs::TS;

use crate::type_modules::TypeModules;
use crate::typescript;

#[test]
fn render_capability_import_and_viewer_directory_type_stay_paired() {
    let modules = typescript::catalogue_modules();
    let capability = &modules["RenderCapability.ts"];
    let import = "import type { VIEWER_DIRECTORY } from \"../../catalogue/delivery_paths.js\";";
    assert_eq!(capability.matches(import).count(), 1);
    assert!(capability.contains("url: `/${typeof VIEWER_DIRECTORY}/components/render`"));
}

#[test]
fn element_map_arrays_and_tuples_are_readonly_with_their_type_imports() {
    let modules = typescript::catalogue_modules();
    let map = &modules["ElementMapV1.ts"];
    assert!(map.contains("strings: ReadonlyArray<string>"));
    assert!(map.contains("regions: ReadonlyArray<ElementRegion>"));
    assert!(map.contains("rows: ReadonlyArray<ElementRow>"));
    for (module, label) in [
        ("ElementPlace.ts", "parent"),
        ("ElementRegion.ts", "kind"),
        ("ElementRow.ts", "tag"),
        ("ElementSource.ts", "path"),
    ] {
        assert!(
            modules[module].contains(&format!("readonly [{label}: ")),
            "{module}"
        );
    }
    assert!(modules["ElementRow.ts"].contains("import type { ElementSource }"));
    assert!(modules["ElementRegion.ts"].contains("import type { ElementPlace }"));
    assert!(modules["ElementRegion.ts"].contains("import type { ElementRegionKind }"));
}

#[derive(TS)]
#[expect(dead_code, reason = "type-only code generation fixture")]
struct LargeFields {
    signed: i64,
    unsigned: u64,
    wide: i128,
}

#[derive(TS)]
#[expect(dead_code, reason = "type-only code generation fixture")]
struct Container {
    values: Vec<LargeFields>,
}

#[test]
fn json_integer_fields_use_numbers_and_dependencies_have_their_own_file() {
    let mut generator = TypeModules::default();
    generator.add::<Container>();
    let modules = generator.finish();
    assert_eq!(modules.len(), 2);
    assert!(modules["Container.ts"].contains("import type { LargeFields }"));
    assert!(modules["LargeFields.ts"].contains("signed: number"));
    assert!(modules["LargeFields.ts"].contains("unsigned: number"));
    assert!(modules["LargeFields.ts"].contains("wide: number"));
    assert!(!modules.values().any(|text| text.contains("bigint")));
}
