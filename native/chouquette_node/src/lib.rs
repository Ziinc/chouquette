//! Runs chouquette apps on embedded Node: the app's bundle (`app.js`, from
//! `chouquette build` with `"runtime": "node"`) in a Node environment on a
//! thread of its own, with every Node API, talking to the host only through
//! levain's C ABI. Next.js apps run here.

use std::path::{Path, PathBuf};

use levain::{App, AppPaths, Runtime, WindowConfig, levain_abi::HostApi};

#[cfg(chouquette_libnode)]
mod node;

/// The embedded Node runtime.
#[derive(Debug, Default)]
pub struct NodeJs;

impl Runtime for NodeJs {
    fn locate(&self, paths: &AppPaths) -> Result<App, String> {
        if let Some(data) = &paths.data {
            let _ = DATA.set(data.clone());
        }
        #[cfg(any(target_os = "android", target_os = "ios"))]
        let unpacked = match &paths.data {
            Some(data) => Some(levain::mobile::unpack(data, |_| Ok(()))?),
            None => None,
        };
        #[cfg(not(any(target_os = "android", target_os = "ios")))]
        let unpacked = None;
        locate_in(&candidates_with(paths, unpacked))
    }

    fn start(&self, app: App, api: &'static HostApi) -> Result<(), String> {
        #[cfg(any(target_os = "android", target_os = "ios"))]
        if let Some(data) = DATA.get() {
            prepare_phone(data, &app.root)?;
        }
        let storage = storage_path(&app.root, DATA.get().map(PathBuf::as_path));
        start(&app.root.join("app.js"), storage, api)
    }
}

/// A phone's app data directory, from `locate` for `start`.
static DATA: std::sync::OnceLock<PathBuf> = std::sync::OnceLock::new();

/// Where `localStorage` is kept: in the phone's data folder, or the OS's
/// data folder under the app's `identifier` (none without one).
fn storage_path(root: &Path, data: Option<&Path>) -> Option<PathBuf> {
    const FILE: &str = "localStorage.json";
    if let Some(data) = data {
        return Some(data.join(FILE));
    }
    let json = std::fs::read(root.join("app.json")).ok()?;
    let app: serde_json::Value = serde_json::from_slice(&json).ok()?;
    let id = app.get("identifier")?.as_str()?;
    Some(dirs::data_dir()?.join(id).join(FILE))
}

/// Where an app may be, in order: `CHOUQUETTE_APP`, the app unpacked from
/// the host library on a phone, then `app/` in the bundle's resources and
/// next to the executable.
fn candidates_with(paths: &AppPaths, unpacked: Option<PathBuf>) -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = std::env::var_os("CHOUQUETTE_APP")
        .map(PathBuf::from)
        .into_iter()
        .collect();
    dirs.extend(unpacked);
    dirs.extend(paths.resources.iter().map(|r| r.join("app")));
    dirs.extend(
        paths
            .exe
            .iter()
            .filter_map(|e| e.parent())
            .map(|d| d.join("app")),
    );
    dirs
}

#[cfg_attr(
    not(any(target_os = "android", target_os = "ios", test)),
    allow(dead_code)
)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Phone {
    Android,
    Ios,
}

/// What Node needs from the environment on a phone, where no shell sets it
/// up: Android has no `TMPDIR` (and no `/tmp`) nor a usable `HOME`; both get
/// a compile cache, keyed by relative paths as iOS's container path changes.
#[cfg_attr(
    not(any(target_os = "android", target_os = "ios", test)),
    allow(dead_code)
)]
fn phone_env(data: &Path, phone: Phone) -> Vec<(&'static str, std::ffi::OsString)> {
    let mut env = Vec::new();
    if phone == Phone::Android {
        env.push(("TMPDIR", data.join("tmp").into()));
        env.push(("HOME", data.into()));
    }
    env.push(("NODE_COMPILE_CACHE", data.join("node-compile-cache").into()));
    env.push(("NODE_COMPILE_CACHE_PORTABLE", "1".into()));
    env
}

/// Sets Node's environment and working directory before it starts: Node
/// reads both once, and an Android app's working directory is `/`.
#[cfg(any(target_os = "android", target_os = "ios"))]
fn prepare_phone(data: &Path, root: &Path) -> Result<(), String> {
    let phone = if cfg!(target_os = "android") {
        Phone::Android
    } else {
        Phone::Ios
    };
    for (name, value) in phone_env(data, phone) {
        if name != "NODE_COMPILE_CACHE_PORTABLE" {
            std::fs::create_dir_all(&value).map_err(|e| format!("{name}: {e}"))?;
        }
        // SAFETY: set before Node starts, which reads them once; nothing
        // else in the host reads these variables.
        unsafe { std::env::set_var(name, value) };
    }
    std::env::set_current_dir(root).map_err(|e| format!("{}: {e}", root.display()))
}

/// Runs the app at `entry` on a new thread, wired to `api`.
#[cfg(chouquette_libnode)]
pub fn start(entry: &Path, storage: Option<PathBuf>, api: &'static HostApi) -> Result<(), String> {
    let node = node::Node::new(api)?;
    let entry = entry.to_owned();
    std::thread::Builder::new()
        .name("chouquette-node".into())
        .spawn(move || {
            if let Err(error) = node.run(&entry, storage.as_deref()) {
                levain::log_line(&format!("chouquette: {error}"));
            }
        })
        .map(drop)
        .map_err(|e| e.to_string())
}

#[cfg(not(chouquette_libnode))]
pub fn start(
    _entry: &Path,
    _storage: Option<PathBuf>,
    _api: &'static HostApi,
) -> Result<(), String> {
    Err("this host was built without Node (CHOUQUETTE_LIBNODE)".into())
}

#[cfg(chouquette_libnode)]
pub use node::Node;

/// The first of `dirs` that holds an `app.js`, with its `app.json`.
pub fn locate_in(dirs: &[PathBuf]) -> Result<App, String> {
    let Some(root) = dirs.iter().find(|dir| dir.join("app.js").is_file()) else {
        let looked: Vec<String> = dirs.iter().map(|d| d.display().to_string()).collect();
        return Err(format!("no app.js in {}", looked.join(", ")));
    };
    let json = std::fs::read(root.join("app.json")).unwrap_or_default();
    let name = serde_json::from_slice::<serde_json::Value>(&json)
        .ok()
        .and_then(|v| v.get("name")?.as_str().map(str::to_owned))
        .unwrap_or_else(|| {
            root.file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default()
        });
    Ok(App {
        root: root.clone(),
        name,
        window: WindowConfig::from_app_json(&json),
        cli: levain::cli_from_app_json(&json),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_storage_lives_in_the_apps_data_folder() {
        let app = tempfile::tempdir().unwrap();
        let data = Path::new("/data/user/0/com.example.next");
        assert_eq!(
            storage_path(app.path(), Some(data)),
            Some(data.join("localStorage.json"))
        );
        assert_eq!(storage_path(app.path(), None), None);
        std::fs::write(
            app.path().join("app.json"),
            r#"{"identifier": "com.example.next"}"#,
        )
        .unwrap();
        assert_eq!(
            storage_path(app.path(), None),
            dirs::data_dir().map(|d| d.join("com.example.next/localStorage.json"))
        );
    }

    #[test]
    fn android_gives_node_a_home_a_tmpdir_and_a_compile_cache() {
        let data = Path::new("/data/user/0/com.example.app");
        let env = phone_env(data, Phone::Android);
        let get = |k: &str| env.iter().find(|(n, _)| *n == k).map(|(_, v)| v.clone());
        assert_eq!(get("TMPDIR"), Some(data.join("tmp").into()));
        assert_eq!(get("HOME"), Some(data.into()));
        assert_eq!(
            get("NODE_COMPILE_CACHE"),
            Some(data.join("node-compile-cache").into())
        );
        assert_eq!(get("NODE_COMPILE_CACHE_PORTABLE"), Some("1".into()));
    }

    #[test]
    fn ios_keeps_the_tmpdir_and_home_it_sets() {
        let env = phone_env(Path::new("/c/Library"), Phone::Ios);
        let names: Vec<&str> = env.iter().map(|(n, _)| *n).collect();
        assert_eq!(names, ["NODE_COMPILE_CACHE", "NODE_COMPILE_CACHE_PORTABLE"]);
    }

    #[test]
    fn locates_an_app_unpacked_on_a_phone_after_chouquette_app() {
        let unpacked = tempfile::tempdir().unwrap();
        std::fs::write(unpacked.path().join("app.js"), "").unwrap();
        let paths = AppPaths {
            exe: None,
            resources: None,
            data: None,
        };
        let dirs = candidates_with(&paths, Some(unpacked.path().to_owned()));
        assert_eq!(locate_in(&dirs).unwrap().root, unpacked.path());
    }
}
