// `chouquette build --target <phone>`: the app embedded in the host library,
// in the Tauri mobile project levain-pack generates and builds.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { build } from "./build.mjs";
import { isNextApp } from "./next.mjs";

/** Phone targets: platform, Tauri target, Rust triple and clang's target. */
/** @type {Record<string, { platform: string, tauri: string, triple: string, abi?: string, clang?: string }>} */
export const targets = {
  "android-x86_64": { platform: "android", tauri: "x86_64", triple: "x86_64-linux-android", abi: "x86_64" },
  "android-arm64": { platform: "android", tauri: "aarch64", triple: "aarch64-linux-android", abi: "arm64-v8a" },
  "ios-sim": { platform: "ios", tauri: "aarch64-sim", triple: "aarch64-apple-ios-sim", clang: "arm64-apple-ios-simulator" },
  ios: { platform: "ios", tauri: "aarch64", triple: "aarch64-apple-ios", clang: "arm64-apple-ios" },
};

/**
 * rquickjs generates its bindings for phones with bindgen, which must parse
 * QuickJS's headers against the phone's SDK, not the build machine's.
 * @param {string} target
 * @param {{ ndk?: string, host?: string, sdk?: string }} paths
 * @returns {[string, string]}
 */
export function bindgenEnv(target, { ndk, host, sdk }) {
  const t = targets[target];
  const name = `BINDGEN_EXTRA_CLANG_ARGS_${t.triple.replaceAll("-", "_")}`;
  if (t.platform === "android") return [name, `--sysroot=${ndk}/toolchains/llvm/prebuilt/${host}/sysroot`];
  return [name, `--sysroot=${sdk} --target=${t.clang}`];
}

/**
 * The levain-pack commands that build `name` for `target`: debug builds
 * (APK, simulator .app) to test, release builds (AAB, IPA) to ship, unsigned:
 * the app's author signs them through Tauri.
 * @param {{ target: string, native: string, archive: string, config: string, out: string, name: string,
 *   release?: boolean, features?: string[], extraEnv?: [string, string][] }} options
 * @returns {[string, string[]][]}
 */
export function mobileSteps({ target, native, archive, config, out, name, release = false, features = [], extraEnv = [] }) {
  const t = targets[target];
  if (!t) throw new Error(`unknown target ${target} (${Object.keys(targets).join(", ")})`);
  const project = join(native, t.platform === "android" ? "chouquette_host" : "chouquette_ios");
  const common = [
    "--project", project, "--config", config, "--env", `LEVAIN_APP_ARCHIVE=${archive}`,
    // Xcode runs Cargo for iOS and passes on only TAURI_* variables; levain reads either.
    ...(t.platform === "ios" ? ["--env", `TAURI_LEVAIN_APP_ARCHIVE=${archive}`] : []),
    ...extraEnv.flatMap(([k, v]) => ["--env", `${k}=${v}`]),
  ];
  const init = ["init", t.platform, ...common];
  const ext = t.platform === "android" ? (release ? "aab" : "apk") : release ? "ipa" : "app";
  const tauri = [
    ...(t.platform === "android" ? [release ? "--aab" : "--apk"] : []),
    "--target", t.tauri,
    ...(release ? [] : ["--debug"]),
    ...(features.length ? ["--features", features.join(",")] : []),
  ];
  const buildArgs = ["build", t.platform, ...common, "--product", `${ext}=${join(out, `${name}.${ext}`)}`, "--", ...tauri];
  return [["levain-pack", init], ["levain-pack", buildArgs]];
}

/**
 * The runtime an app's build targets: chouquette.json's, else Node for a
 * Next.js app (its build writes "runtime": "node"), else QuickJS.
 * @param {string} dir
 * @param {{ runtime?: string }} config
 */
export const runtimeOf = (dir, config) => config.runtime ?? (isNextApp(dir) ? "node" : "quickjs");

/**
 * The Tauri config of a phone build. A Node app on iOS embeds nodejs-mobile's
 * NodeMobile.xcframework, which Tauri links and copies into the app.
 * @param {{ pkg: { name: string, version?: string }, config: { identifier: string, runtime?: string },
 *   target: string, libnode?: string }} options
 * @returns {{ productName: string, version: string, identifier: string, bundle?: { iOS: { frameworks: string[] } } }}
 */
export function tauriConfig({ pkg, config, target, libnode }) {
  const out = { productName: pkg.name, version: pkg.version ?? "0.1.0", identifier: config.identifier };
  if (config.runtime === "node" && libnode && targets[target]?.platform === "ios")
    return { ...out, bundle: { iOS: { frameworks: [join(libnode, "NodeMobile.xcframework")] } } };
  return out;
}

/**
 * The libraries a Node app on Android packages beside the host's library, as
 * [from, to] pairs into the generated project: libnode, and the NDK's C++
 * library both it and the host link. None on iOS (see `tauriConfig`).
 * @param {{ target: string, libnode: string, project: string, ndk?: string, host?: string }} options
 * @returns {[string, string][]}
 */
export function nodeLibs({ target, libnode, project, ndk, host }) {
  const t = targets[target];
  if (t.platform !== "android") return [];
  const jni = join(project, "gen/android/app/src/main/jniLibs", t.abi);
  return [
    [join(libnode, "lib", t.abi, "libnode.so"), join(jni, "libnode.so")],
    [join(ndk, "toolchains/llvm/prebuilt", host, "sysroot/usr/lib", t.triple, "libc++_shared.so"), join(jni, "libc++_shared.so")],
  ];
}

/** Builds the app at `dir` for a phone into `out`; returns the product's path. */
export async function buildMobile({ dir, target, out = join(dir, "dist", target), release = false, features = [] }) {
  const pkg = (await import(join(dir, "package.json"), { with: { type: "json" } })).default;
  const config = (await import(join(dir, "chouquette.json"), { with: { type: "json" } })).default;
  const t = targets[target];
  if (!t) throw new Error(`unknown target ${target} (${Object.keys(targets).join(", ")})`);
  // Node apps (Next.js) link nodejs-mobile's libnode: scripts/fetch-libnode-mobile.sh.
  const runtime = runtimeOf(dir, config);
  const libnode = runtime === "node" ? process.env.CHOUQUETTE_LIBNODE : undefined;
  if (runtime === "node" && !libnode)
    throw new Error(`a Node app on ${t.platform} needs CHOUQUETTE_LIBNODE: run scripts/fetch-libnode-mobile.sh ${t.platform} <dir>`);
  const work = mkdtempSync(join(tmpdir(), "chouquette-mobile-"));
  const app = join(work, "app");
  await build({ dir, out: app, minify: release });
  const archive = join(work, "app.tar.gz");
  execFileSync("tar", ["czf", archive, "-C", app, "."]);
  const tauri = join(work, "tauri.json");
  writeFileSync(tauri, JSON.stringify(tauriConfig({ pkg, config: { ...config, runtime }, target, libnode })));
  mkdirSync(out, { recursive: true });
  // Until the hosts ship on npm (M4): the native workspace of this checkout.
  const native = resolve(process.env.CHOUQUETTE_NATIVE ?? join(import.meta.dirname, "../../../native"));
  const ndk = process.env.ANDROID_NDK_HOME ?? process.env.NDK_HOME;
  const host = `${process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "windows" : "linux"}-x86_64`;
  /** @type {[string, string][]} */
  const extraEnv = [bindgenEnv(target, {
    ndk,
    host,
    sdk: t.platform === "ios" ? execFileSync("xcrun", ["--sdk", target === "ios" ? "iphoneos" : "iphonesimulator", "--show-sdk-path"], { encoding: "utf8" }).trim() : undefined,
  })];
  // Xcode runs Cargo for iOS and passes on only TAURI_* variables.
  if (libnode) extraEnv.push(["CHOUQUETTE_LIBNODE", libnode], ["TAURI_CHOUQUETTE_LIBNODE", libnode]);
  const [init, buildStep] = mobileSteps({ target, native, archive, config: tauri, out: resolve(out), name: pkg.name, release, features, extraEnv });
  const run = ([cmd, args]) => execFileSync(process.env.LEVAIN_PACK ?? cmd, args, { stdio: "inherit" });
  run(init);
  // `init` generated the project afresh; Node's libraries go in before the build.
  if (libnode)
    for (const [from, to] of nodeLibs({ target, libnode, ndk, host, project: join(native, "chouquette_host") })) {
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
    }
  run(buildStep);
  return out;
}
