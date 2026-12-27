#!/bin/sh
# Builds core/near.wasm from near.c and writes the same bytes into js/near.wasm.js for pages.
set -e
cd "$(dirname "$0")"
clang --target=wasm32 -O3 -ffreestanding -nostdlib -fno-builtin-memcpy -Wall -Wextra \
  -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=16384 \
  -Wl,--export=buf -Wl,--export=room -Wl,--export=margins -Wl,--export-memory -o near.wasm near.c
node -e '
const b = require("fs").readFileSync("near.wasm").toString("base64");
require("fs").writeFileSync("../js/near.wasm.js", "// Built from core/near.c by core/build.sh. Do not edit.\nexport const NEAR = \"" + b + "\";\n");
console.log("near.wasm", b.length * 3 / 4 | 0, "bytes");'
