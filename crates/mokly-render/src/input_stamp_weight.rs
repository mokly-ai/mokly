//! Conservative charges of a retained stamp include its paths, digests, and names.

use std::path::PathBuf;

use crate::input_stamp::InputStamp;
use crate::template_lookups::TemplateLookup;

impl InputStamp {
    pub(crate) fn retained_bytes(&self) -> usize {
        let files: usize = self
            .files
            .iter()
            .chain(self.unretained.iter())
            .map(|(path, digest)| {
                path.capacity()
                    + digest.as_ref().map_or(0, String::capacity)
                    + size_of_val(path)
                    + size_of_val(digest)
            })
            .sum();
        let directories: usize = self
            .directories
            .iter()
            .map(|((path, glob), files)| {
                path.capacity()
                    + glob.capacity()
                    + size_of_val(path)
                    + size_of_val(glob)
                    + files.as_ref().map_or(0, |files| {
                        files.capacity() * size_of::<PathBuf>()
                            + files.iter().map(|path| path.capacity()).sum::<usize>()
                    })
            })
            .sum();
        let memberships: usize = self
            .memberships
            .iter()
            .map(|(path, names)| {
                path.capacity()
                    + names.as_ref().map_or(0, |names| {
                        names
                            .iter()
                            .map(|name| size_of_val(name) + name.capacity())
                            .sum::<usize>()
                    })
            })
            .sum();
        let assets: usize = self
            .assets
            .iter()
            .chain(self.identities.iter())
            .map(|(path, stamp)| {
                path.capacity()
                    + size_of_val(stamp)
                    + stamp
                        .as_ref()
                        .map_or(0, |(node, hash)| node.identity.capacity() + hash.capacity())
            })
            .sum();
        let projections: usize = self
            .projections
            .iter()
            .map(|(path, node)| {
                size_of_val(path)
                    + path.capacity()
                    + size_of_val(node)
                    + node
                        .as_ref()
                        .and_then(Option::as_ref)
                        .map_or(0, |node| node.identity.capacity())
            })
            .sum();
        let vite_env: usize = self
            .vite_env
            .iter()
            .map(|input| {
                size_of_val(input)
                    + input.name.capacity()
                    + input.file.as_ref().map_or(0, String::capacity)
                    + input.digest.as_ref().map_or(0, String::capacity)
            })
            .sum();
        let previews: usize = self
            .previews
            .iter()
            .chain(&self.storybook_setups)
            .map(|(path, file)| {
                size_of_val(path)
                    + size_of_val(file)
                    + path.capacity()
                    + file.as_ref().map_or(0, PathBuf::capacity)
            })
            .sum();
        let physical: usize = self
            .physical
            .iter()
            .map(|(path, file)| {
                let file_bytes = file.iter().flatten().map(PathBuf::capacity).sum::<usize>();
                size_of_val(path) + path.capacity() + size_of_val(file) + file_bytes
            })
            .sum();
        let templates: usize = self
            .templates
            .iter()
            .map(TemplateLookup::retained_bytes)
            .sum();
        let starts: usize = self
            .template_starts
            .iter()
            .map(|(path, real)| 2 * size_of_val(path) + path.capacity() + real.capacity())
            .sum();
        let absent: usize = self
            .absent
            .iter()
            .chain(&self.passed_folders)
            .map(|path| size_of_val(path) + path.capacity())
            .sum();
        let limited = self.limited_places.iter();
        let absent = limited.fold(absent, |sum, name| {
            sum + size_of_val(name) + name.capacity()
        });
        (files + directories + memberships + assets + projections + physical + vite_env + previews)
            .saturating_add(absent)
            .saturating_add(templates)
            .saturating_add(starts)
            .saturating_mul(2)
    }
}
