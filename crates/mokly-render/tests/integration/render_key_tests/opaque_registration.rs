//! An opaque story registration depends on the stories module's import closure.

use std::fs;

use mokly_graph::key::{NodeKind, key};
use mokly_graph::render_inputs::{RenderKeys, with_catalogue_inputs};

use super::{Consumer, consumer};

const STORY: &str = "specs/Opaque.stories.tsx";
const BARREL: &str = "specs/opaque-barrel.ts";
const SCREENS: [&str; 3] = [
    "specs/s/s.mockup.tsx",
    "specs/t/t.mockup.tsx",
    "specs/u/u.mockup.tsx",
];

fn keys(consumer: &Consumer) -> [String; 4] {
    let catalogue = consumer.prepare().unwrap();
    let generation = catalogue.javascript.generation.as_ref().unwrap();
    let registration = generation
        .story_registrations
        .iter()
        .find(|registration| registration.handle == format!("{STORY}#default"))
        .unwrap();
    assert!(registration.modules.values().all(Vec::is_empty));
    with_catalogue_inputs(&consumer.config(), &catalogue, generation, |inputs| {
        let keys = RenderKeys::build(inputs, key(NodeKind::RenderInputs, &[b"fallback"]));
        [SCREENS[0], SCREENS[1], SCREENS[2], STORY].map(|module| {
            let result = keys.module(module);
            assert_ne!(result, keys.fallback(), "{module}");
            result.0.clone()
        })
    })
}

fn check_opaque_registration(vite: bool, barrel: &str) {
    let consumer = consumer();
    if vite {
        consumer.replace(
            "mokly.config.json",
            "\"roots\":",
            "\"compiler\": \"vite\",\n  \"roots\":",
        );
        consumer.write(
            "vite.config.ts",
            "import react from '@vitejs/plugin-react'; export default { plugins: [react()] };",
        );
    }
    consumer.write(
        "specs/opaque-views.ts",
        "export const Views = { First: () => null, Second: () => null };",
    );
    consumer.write(BARREL, barrel);
    consumer.write(
        STORY,
        "import { First, Second } from './opaque-barrel.js';\n\
         export default { title: 'Opaque', component: First };\n\
         export const Primary = {};",
    );

    let before = keys(&consumer);
    let unrelated = fs::read_to_string(consumer.root().join(SCREENS[2])).unwrap();
    consumer.write(SCREENS[2], &format!("{unrelated}\n// Unrelated edit"));
    let after_unrelated = keys(&consumer);
    assert_ne!(before[2], after_unrelated[2], "the edited screen changes");
    for index in [0, 1, 3] {
        assert_eq!(
            before[index], after_unrelated[index],
            "an unrelated screen edit keeps other render keys, Vite = {vite}",
        );
    }

    consumer.replace(STORY, "component: First", "component: Second");
    let after_retarget = keys(&consumer);
    for (before, after) in after_unrelated.iter().zip(&after_retarget) {
        assert_ne!(
            before, after,
            "retarget moves the shared key, Vite = {vite}"
        );
    }

    consumer.replace(BARREL, "as Second", "as PreviousSecond");
    consumer.replace(BARREL, "as First", "as Second");
    consumer.replace(BARREL, "as PreviousSecond", "as First");
    let after_barrel = keys(&consumer);
    for (before, after) in after_retarget.iter().zip(after_barrel) {
        assert_ne!(
            *before, after,
            "barrel re-point moves the shared key, Vite = {vite}"
        );
    }
}

const INSTALLED: &str =
    "export { Slot as First, Slottable as Second } from '@radix-ui/react-slot';";

#[test]
fn opaque_installed_story_registrations_use_only_their_closure_under_esbuild() {
    check_opaque_registration(false, INSTALLED);
}

#[test]
fn opaque_installed_story_registrations_use_only_their_closure_under_vite() {
    check_opaque_registration(true, INSTALLED);
}

#[test]
fn opaque_repository_object_members_use_only_their_closure_under_esbuild() {
    check_opaque_registration(
        false,
        "import { Views } from './opaque-views.js';\n\
         const { First, Second } = Views;\n\
         export { First as First, Second as Second };",
    );
}
