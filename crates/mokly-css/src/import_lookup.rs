//! Choose between the files that the real and the written path of a stylesheet give.

use crate::error::Result;
use crate::import_start::{Start, Starts};
use crate::package_copy;
use crate::resolver::{Import, SourceResolver};

impl SourceResolver {
    /// Resolve the `request` that the aliases give for `specifier`. The file comes from the real
    /// path of the stylesheet, with the name that the written path gives for the same file. A
    /// package of the written path stays when the real path gives none, or only a copy whose
    /// assets have no route.
    pub(crate) fn lookup(
        &self,
        importer: &str,
        specifier: &str,
        request: &str,
        aliased: bool,
    ) -> Result<Import> {
        let search = |start: &Start| self.search(importer, specifier, request, aliased, start);
        if aliased {
            let file = format!("{}/package.json", self.settings.config_directory);
            return search(&Start {
                file: file.trim_start_matches('/').into(),
                places: Vec::new(),
            });
        }
        let files = self.files(None);
        let Starts { mut real, written } = Starts::of(&files, importer, request);
        let Some(written) = written else {
            return search(&real);
        };
        let named = search(&written).ok();
        let mut found = search(&real);
        let one_name = matches!(
            (&named, &found),
            (Some(named), Ok(found)) if named.file.path == found.file.path
        );
        if one_name {
            return found;
        }
        let physical = |import: &Import| files.physical(&import.file.path);
        let readable = |import: &Import| files.confined(&import.file.path);
        let named = named.filter(readable);
        let same = |found: &Import| {
            let named = named.as_ref();
            named.is_some_and(|named| physical(named) == physical(found))
        };
        // A link outside `node_modules` gives no file, so the packages follow.
        if found
            .as_ref()
            .is_ok_and(|found| !found.package && !same(found) && !readable(found))
        {
            real.places.clear();
            found = search(&real);
        }
        let stays = |named: &Import| match &found {
            Ok(found) if same(found) => true,
            Ok(found) => {
                found.package && package_copy::stays(&files, &named.file.path, &found.file.path)
            }
            Err(_) => named.package,
        };
        if named.as_ref().is_some_and(stays) {
            return named.map_or(found, Ok);
        }
        found
    }
}
