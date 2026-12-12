//! Fixed folders, files and programs inside a branch sandbox.

/// The home folder of the sandbox user, outside the work tree.
pub(crate) const HOME: &str = "/home/user";

/// The work tree of the branch.
pub(crate) const REPO: &str = "/workspace/repo";

/// The clone token file, relative to [`HOME`].
pub(crate) const CREDENTIAL_FILE: &str = ".mokly-clone-credentials";

/// The clone token file as an absolute path.
pub(crate) const CREDENTIAL_PATH: &str = "/home/user/.mokly-clone-credentials";

/// The folder of the PID file and the log of `mokly connect`.
pub(crate) const CONNECT_STATE: &str = "/home/user/.mokly";

/// The `PATH` of `mokly connect`: absolute folders outside the work tree only.
pub(crate) const CONNECT_PATH: &str = "/usr/local/bin:/usr/bin:/bin";

/// The Node.js of the template, which runs the connect launcher.
pub(crate) const NODE: &str = "/usr/local/bin/node";

/// The Mokly CLI of the template.
pub(crate) const MOKLY: &str = "/usr/local/bin/mokly";
