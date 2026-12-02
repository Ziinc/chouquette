#!/usr/bin/env bash
# Fetches Node for phones, the embedded Node runtime's libnode there:
# nodejs-mobile's Node 26 builds (github.com/fogtape/nodejs-mobile), pinned
# by version and SHA-256.
#
#   scripts/fetch-libnode-mobile.sh <android|ios> <out-dir>
#
# <out-dir> gets include/node/ and, for Android, lib/<abi>/libnode.so
# (arm64-v8a, armeabi-v7a, x86_64); for iOS, NodeMobile.xcframework.
set -euo pipefail

version=26.12.1-0
platform=${1:?usage: fetch-libnode-mobile.sh <android|ios> <out-dir>}
# A case, not an associative array: macOS's bash is 3.2.
case $platform in
  android) sha256=58e0b7d9455b06703d4001eddfe0445f9cd9671b9045b665dce0e725cd7b994e ;;
  ios) sha256=7497ed7513016dd66c4ade068234f11374be4d9f58f47aaf63b857e4c968da1f ;;
  *) echo "unknown platform $platform (android, ios)" >&2; exit 2 ;;
esac
out=$(mkdir -p "${2:?usage: fetch-libnode-mobile.sh <android|ios> <out-dir>}" && cd "$2" && pwd)

zip=nodejs-mobile-$platform-$version.zip
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl -fsSL -o "$work/$zip" "https://github.com/fogtape/nodejs-mobile/releases/download/v$version/$zip"
# shasum: macOS has no sha256sum.
echo "$sha256  $work/$zip" | shasum -a 256 -c -
unzip -q "$work/$zip" -d "$work/x"

rm -rf "$out/include" "$out/lib" "$out/NodeMobile.xcframework"
mv "$work/x/include" "$out/include"
case $platform in
  android) mv "$work/x/bin" "$out/lib" ;;
  ios) mv "$work/x/NodeMobile.xcframework" "$out/" ;;
esac
echo "nodejs-mobile $version ($platform) in $out"
