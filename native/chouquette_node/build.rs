//! Compiles the C++ shim against libnode and links it. `CHOUQUETTE_LIBNODE`
//! names a directory with `include/node/` and the library:
//!
//! - desktop: `lib/`, from `scripts/build-libnode.sh`;
//! - Android: `lib/<abi>/libnode.so`, and iOS: `NodeMobile.xcframework`,
//!   from `scripts/fetch-libnode-mobile.sh` (nodejs-mobile's builds).
//!
//! Xcode passes only `TAURI_*` variables on to Cargo, so iOS builds read
//! `TAURI_CHOUQUETTE_LIBNODE`. Without either the crate builds, and the
//! runtime reports that this host has no Node.
use std::env;
use std::path::PathBuf;

fn main() {
    println!("cargo::rustc-check-cfg=cfg(chouquette_libnode)");
    println!("cargo::rerun-if-env-changed=CHOUQUETTE_LIBNODE");
    println!("cargo::rerun-if-env-changed=TAURI_CHOUQUETTE_LIBNODE");
    println!("cargo::rerun-if-changed=shim/shim.cc");
    let Some(dir) = env::var_os("CHOUQUETTE_LIBNODE")
        .or_else(|| env::var_os("TAURI_CHOUQUETTE_LIBNODE"))
        .map(PathBuf::from)
    else {
        return;
    };
    let os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    let mut build = cc::Build::new();
    // MSVC reports __cplusplus as C++98 unless asked; V8's headers check it.
    if env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        build.flag("/Zc:__cplusplus");
    }
    build
        .cpp(true)
        .std("c++20")
        .file("shim/shim.cc")
        .include(dir.join("include/node"))
        .define("NODE_WANT_INTERNALS", "0")
        .warnings(false)
        .compile("chouquette_node_shim");
    match os.as_str() {
        // The app packages libnode.so beside the host's library.
        "android" => {
            let arch = env::var("CARGO_CFG_TARGET_ARCH").unwrap_or_default();
            let abi = match arch.as_str() {
                "aarch64" => "arm64-v8a",
                "arm" => "armeabi-v7a",
                other => other,
            };
            println!(
                "cargo::rustc-link-search=native={}",
                dir.join("lib").join(abi).display()
            );
            println!("cargo::rustc-link-lib=dylib=node");
        }
        // The host is a static library; the app's Xcode project links and
        // embeds the framework.
        "ios" => {
            let sim = env::var("TARGET").is_ok_and(|t| t.ends_with("-sim"));
            let slice = if sim {
                "ios-arm64-simulator"
            } else {
                "ios-arm64"
            };
            let framework = dir.join("NodeMobile.xcframework").join(slice);
            println!("cargo::rustc-link-search=framework={}", framework.display());
            println!("cargo::rustc-link-lib=framework=NodeMobile");
        }
        _ => {
            let lib = dir.join("lib");
            println!("cargo::rustc-link-search=native={}", lib.display());
            // Node's Windows import library is libnode.lib; elsewhere the lib prefix is implied.
            let name = if os == "windows" { "libnode" } else { "node" };
            println!("cargo::rustc-link-lib=dylib={name}");
            // Tests and the dev host find libnode where it was built; a shipped
            // host carries it beside the executable ($ORIGIN, @executable_path).
            if os != "windows" {
                println!("cargo::rustc-link-arg=-Wl,-rpath,{}", lib.display());
            }
        }
    }
    println!("cargo::rustc-cfg=chouquette_libnode");
}
