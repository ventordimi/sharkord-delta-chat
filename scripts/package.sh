#!/bin/bash
# Packs the plugin into out/, as one archive for the plugin settings of the app on every
# system. The app takes the core for its own system out of it. Needs `npm ci`.
set -euo pipefail
cd "$(dirname "$0")/.."

stage=$(mktemp -d)
folder=$stage/delta-chat

trap 'rm -r "$stage"' EXIT
npm run build
rm -rf out
mkdir -p out "$folder"
# the picture goes into the manifest, as those of Sharkord have it
node --input-type=commonjs -e '
  const { readFileSync, writeFileSync } = require("node:fs");
  const picture = readFileSync("src/delta.svg").toString("base64");
  const manifest = JSON.parse(readFileSync("manifest.json"));

  manifest.logo = `data:image/svg+xml;base64,${picture}`;
  writeFileSync(`${process.argv[1]}/manifest.json`, JSON.stringify(manifest, null, 2));
' "$folder"
cp -r dist "$folder/app"

for system in windows linux android-arm64; do
  core=$(bash scripts/core.sh "$system")
  mkdir -p "$folder/bin/$system"
  cp "$core" "$folder/bin/$system/"
done

tar --owner=0 --group=0 -C "$stage" -czf out/delta-chat-plugin.tar.gz delta-chat
ls -l out
