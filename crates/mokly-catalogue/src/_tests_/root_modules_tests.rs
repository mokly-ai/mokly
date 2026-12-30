use std::collections::BTreeMap;

use super::RootModules;

#[test]
fn a_handle_names_the_longest_known_module_before_a_hash() {
    let modules = ["specs/a.tsx", "specs/b#c.tsx", "real/d#e.tsx"]
        .map(|path| (path.to_owned(), Vec::new()))
        .into();
    let names = BTreeMap::from([
        ("specs/a.tsx".to_owned(), "specs/a.tsx".to_owned()),
        ("linked/d#e.tsx".to_owned(), "real/d#e.tsx".to_owned()),
        ("linked/gone.tsx".to_owned(), "real/gone.tsx".to_owned()),
    ]);
    let roots = RootModules {
        modules: &modules,
        names: &names,
    };
    for (handle, expected) in [
        (
            "specs/a.tsx#Screen:slot:0:children",
            Some(("specs/a.tsx", "specs/a.tsx")),
        ),
        (
            "specs/b#c.tsx#default",
            Some(("specs/b#c.tsx", "specs/b#c.tsx")),
        ),
        (
            "linked/d#e.tsx#default",
            Some(("linked/d#e.tsx", "real/d#e.tsx")),
        ),
        ("linked/gone.tsx#default", None),
        ("other.tsx#default", None),
    ] {
        assert_eq!(roots.handle(handle), expected, "{handle}");
    }
}
