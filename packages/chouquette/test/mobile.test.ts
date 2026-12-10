import { expect, test } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bindgenEnv, mobileSteps, nodeLibs, runtimeOf, tauriConfig } from "../cli/mobile.mjs";

const common = { native: "/n", archive: "/t/app.tar.gz", config: "/t/tauri.json", out: "/o", name: "counter" };
const env = ["--env", "LEVAIN_APP_ARCHIVE=/t/app.tar.gz"];

test("an Android emulator build", () => {
  expect(mobileSteps({ ...common, target: "android-x86_64" })).toEqual([
    ["levain-pack", ["init", "android", "--project", "/n/chouquette_host", "--config", "/t/tauri.json", ...env]],
    ["levain-pack", ["build", "android", "--project", "/n/chouquette_host", "--config", "/t/tauri.json", ...env,
      "--product", "apk=/o/counter.apk", "--", "--apk", "--target", "x86_64", "--debug"]],
  ]);
});

// Xcode runs Cargo for iOS and passes on only TAURI_* variables.
const iosEnv = [...env, "--env", "TAURI_LEVAIN_APP_ARCHIVE=/t/app.tar.gz"];

test("an iOS simulator build", () => {
  expect(mobileSteps({ ...common, target: "ios-sim" })).toEqual([
    ["levain-pack", ["init", "ios", "--project", "/n/chouquette_ios", "--config", "/t/tauri.json", ...iosEnv]],
    ["levain-pack", ["build", "ios", "--project", "/n/chouquette_ios", "--config", "/t/tauri.json", ...iosEnv,
      "--product", "app=/o/counter.app", "--", "--target", "aarch64-sim", "--debug"]],
  ]);
});

// Signing is the app author's, through Tauri: chouquette never signs.
test("release builds for phones, unsigned", () => {
  const android = mobileSteps({ ...common, target: "android-arm64", release: true });
  expect(android[0][1]).not.toContain("--signing-env");
  expect(android[1][1].slice(-6)).toEqual(["--product", "aab=/o/counter.aab", "--", "--aab", "--target", "aarch64"]);
  const ios = mobileSteps({ ...common, target: "ios", release: true });
  expect(ios[1][1].slice(-5)).toEqual(["--product", "ipa=/o/counter.ipa", "--", "--target", "aarch64"]);
});

test("a signing environment is not passed on", () => {
  const steps = mobileSteps({ ...common, target: "android-arm64", release: true, signingEnv: "COUNTER_ANDROID" } as never);
  expect(steps.flatMap(([, args]) => args)).not.toContain("--signing-env");
});

test("an unknown target is refused", () => {
  expect(() => mobileSteps({ ...common, target: "web" })).toThrow(/android-x86_64/);
});

test("bindgen parses QuickJS's headers against the phone's SDK", () => {
  expect(bindgenEnv("android-arm64", { ndk: "/ndk", host: "linux-x86_64" })).toEqual([
    "BINDGEN_EXTRA_CLANG_ARGS_aarch64_linux_android",
    "--sysroot=/ndk/toolchains/llvm/prebuilt/linux-x86_64/sysroot",
  ]);
  expect(bindgenEnv("ios-sim", { sdk: "/sdk/iPhoneSimulator.sdk" })).toEqual([
    "BINDGEN_EXTRA_CLANG_ARGS_aarch64_apple_ios_sim",
    "--sysroot=/sdk/iPhoneSimulator.sdk --target=arm64-apple-ios-simulator",
  ]);
  expect(bindgenEnv("ios", { sdk: "/sdk/iPhoneOS.sdk" })[1]).toBe("--sysroot=/sdk/iPhoneOS.sdk --target=arm64-apple-ios");
});

test("the build passes bindgen's flags to levain-pack", () => {
  const steps = mobileSteps({ ...common, target: "android-x86_64", extraEnv: [["K", "V W"], ["L", "1"]] });
  expect(steps[1][1]).toContain("K=V W");
  expect(steps[1][1]).toContain("L=1");
});

// Node apps on phones: nodejs-mobile's libnode, from scripts/fetch-libnode-mobile.sh.
const pkg = { name: "starter", version: "1.2.0" };

test("a phone's Tauri config names the app", () => {
  expect(tauriConfig({ pkg, config: { identifier: "com.example.starter" }, target: "android-arm64" })).toEqual({
    productName: "starter", version: "1.2.0", identifier: "com.example.starter",
  });
});

test("a Node app on iOS embeds NodeMobile.xcframework", () => {
  const config = { identifier: "com.example.starter", runtime: "node" };
  expect(tauriConfig({ pkg, config, target: "ios-sim", libnode: "/ln" }).bundle).toEqual({
    iOS: { frameworks: ["/ln/NodeMobile.xcframework"] },
  });
  expect(tauriConfig({ pkg, config, target: "android-arm64", libnode: "/ln" }).bundle).toBeUndefined();
});

test("a Node app on Android packages libnode and the NDK's C++ library beside the host", () => {
  expect(nodeLibs({ target: "android-x86_64", libnode: "/ln", ndk: "/ndk", host: "linux-x86_64", project: "/n/chouquette_host" })).toEqual([
    ["/ln/lib/x86_64/libnode.so", "/n/chouquette_host/gen/android/app/src/main/jniLibs/x86_64/libnode.so"],
    ["/ndk/toolchains/llvm/prebuilt/linux-x86_64/sysroot/usr/lib/x86_64-linux-android/libc++_shared.so",
      "/n/chouquette_host/gen/android/app/src/main/jniLibs/x86_64/libc++_shared.so"],
  ]);
  expect(nodeLibs({ target: "android-arm64", libnode: "/ln", ndk: "/ndk", host: "linux-x86_64", project: "/p" })[0][0])
    .toBe("/ln/lib/arm64-v8a/libnode.so");
  expect(nodeLibs({ target: "ios", libnode: "/ln", project: "/p" })).toEqual([]);
});

test("a Next.js app runs on Node, as its build says", () => {
  const next = mkdtempSync(join(tmpdir(), "cq-next-"));
  writeFileSync(join(next, "next.config.ts"), "");
  expect(runtimeOf(next, {})).toBe("node");
  const plain = mkdtempSync(join(tmpdir(), "cq-app-"));
  expect(runtimeOf(plain, {})).toBe("quickjs");
  expect(runtimeOf(plain, { runtime: "node" })).toBe("node");
});
