//! Focused design contracts over real, lazily rendered catalogue documents.

mod design_behaviour;

#[test]
fn design_parent_views_use_the_parents_own_props() {
    design_behaviour::own_props::check();
}
