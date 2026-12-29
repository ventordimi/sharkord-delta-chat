#!/bin/bash
# The core of Delta Chat as a program of its own, as Delta Chat publishes it
# with its desktop app. `core.sh windows`, `linux` or `android-arm64` tells where it is.
set -euo pipefail

version=2.73.0
folder=${DELTA_PATH:-$HOME/.cache/deltachat}/$version/${1:-}

case ${1:-} in
  windows)
    package=stdio-rpc-server-win32-x64
    program=deltachat-rpc-server.exe
    sum=e9fd09d8174f0c8c875b6e3c4985712c595ed77540251c4f4bb80a27da58c12c
    ;;
  linux)
    package=stdio-rpc-server-linux-x64
    program=deltachat-rpc-server
    sum=f231da493dc6aa26291042d562b16db3ad0a01d4c1aa905b7e27cb3e123f85f6
    ;;
  android-arm64)
    package=stdio-rpc-server-android-arm64
    program=deltachat-rpc-server
    sum=eaec507ee420d80f9fb71519964d1091b1ee336aa3a5a4274a4895f23f347b31
    ;;
  *)
    echo "for windows, linux or android-arm64?" >&2
    exit 1
    ;;
esac

if ! echo "$sum  $folder/$program" | sha256sum --check > /dev/null 2>&1; then
  mkdir -p "$folder"
  curl --silent --show-error --fail --location --retry 5 \
    "https://registry.npmjs.org/@deltachat/$package/-/$package-$version.tgz" |
    tar -xzO "package/$program" > "$folder/$program"
  echo "$sum  $folder/$program" | sha256sum --check --quiet >&2
  chmod +x "$folder/$program"
fi

echo "$folder/$program"
