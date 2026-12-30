//! A root module behind a symbolic link has the key of the module that the graph names.

use super::support::{A, Fixture, RENDERER};

const LINK: &str = "links/entry.tsx";

/// A fixture whose module `A` is the entry module at `LINK`.
fn linked() -> Fixture {
    let mut fixture = Fixture::new();
    let binding = fixture.bindings.remove(&format!("{A}#default")).unwrap();
    fixture.bindings.insert(format!("{LINK}#default"), binding);
    fixture.renderers.insert(LINK.into(), RENDERER.into());
    let names = &mut fixture.generation.root_modules;
    names.insert(LINK.into(), A.into());
    fixture
}

#[test]
fn a_linked_entry_module_has_the_key_of_the_module_that_its_link_leads_to() {
    let mut fixture = linked();
    let (first, _) = fixture.reuse(None);
    assert_ne!(first.module(LINK), first.fallback());
    fixture.digest("lib/other.ts", "other@2");
    let (unrelated, jobs) = fixture.reuse(Some(&first));
    assert_eq!(jobs, 0, "no closure holds the edited module");
    assert_eq!(unrelated.module(LINK), first.module(LINK));
    fixture.digest("lib/leaf.ts", "leaf@2");
    let (edited, _) = fixture.reuse(Some(&unrelated));
    assert_ne!(edited.module(LINK), first.module(LINK));

    let names = &mut fixture.generation.root_modules;
    names.insert(LINK.into(), "lib/other.ts".into());
    let (led_away, _) = fixture.reuse(Some(&edited));
    assert_eq!(led_away.modules, fixture.reuse(None).0.modules);
    assert_ne!(led_away.module(LINK), edited.module(LINK));
}

/// The declaring module holds the binding before and after, so its own fact stays equal.
#[test]
fn a_link_that_comes_to_lead_to_the_declaring_module_moves_the_key() {
    let mut fixture = linked();
    let declarer = "lib/other.ts";
    let declarations = &mut fixture.declarations;
    declarations.insert(format!("{LINK}#default"), declarer.into());
    let (barrel, _) = fixture.reuse(None);

    let names = &mut fixture.generation.root_modules;
    names.insert(LINK.into(), declarer.into());
    let (direct, _) = fixture.reuse(Some(&barrel));
    assert_eq!(direct.modules, fixture.reuse(None).0.modules);
    assert_ne!(direct.module(LINK), barrel.module(LINK));
}
