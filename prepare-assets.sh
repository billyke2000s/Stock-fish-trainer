#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
assets=app/src/main/assets
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
# fetch PACKAGE VERSION SHA256 [PATH-IN-PACKAGE ASSET-NAME]...
# Downloads an npm tarball, checks its pinned SHA-256 and copies files into the app assets.
fetch() {
    local name=$1 version=$2 digest=$3
    shift 3
    curl --retry 3 -fsSL "https://registry.npmjs.org/$name/-/$name-$version.tgz" -o "$temp/package.tgz"
    echo "$digest  $temp/package.tgz" | sha256sum -c -
    if [[ $# -eq 0 ]]; then set -- "$name" "$name"; fi
    while [[ $# -gt 0 ]]; do
        tar xOf "$temp/package.tgz" "package/$1" > "$assets/$2"
        shift 2
    done
}
fetch chess.js 0.10.3 c7b7e163abc8cbafd735550c9f9af260a67dbeebf28f51684749cfb9772b20b9
# Stockfish 19 (GPL-3.0), lite single-threaded WebAssembly build. It needs no special
# headers and loads stockfish.wasm from next to stockfish.js.
fetch stockfish 19.0.2 0b56a53aac1f99c7581b04de1b0f9a0a34de4a85193691b1dce613aa43938cbe \
    bin/stockfish-19-lite-single.js stockfish.js \
    bin/stockfish-19-lite-single.wasm stockfish.wasm
# ONNX Runtime Web (MIT) runs the Maia-3 model for the Easy, Medium and Hard opponents.
fetch onnxruntime-web 1.31.1 bdccdb9fbb9ab537247c0c734e9b1d2b1b338b4f2a09faa58f0dc1cfa27c312c \
    dist/ort.wasm.min.js ort.wasm.js \
    dist/ort-wasm-simd-threaded.mjs ortwasm.mjs \
    dist/ort-wasm-simd-threaded.wasm ortwasm.wasm
# Maia-3 5M weights (CSSLab), as bundled in maia3-js (MIT wrapper).
fetch maia3-js 0.2.0 2eb36817b6bee60d7df2a16fd5a215c46702df2c1e388d1879c665e9a4fc160c \
    models/maia3_5m.onnx maia.onnx
echo "f7bd01b3e41dceb5e93eb9f4c61e9c4db8b35411effd1d8c984b006cd74bb804  $assets/maia.onnx" | sha256sum -c -

# Pin the source used by the Android CPU inference library.
llama_dir=app/src/main/cpp/llama.cpp
llama_commit=60a76588106d22ccacd6b1a0d15d8545861d0a0d
if [[ ! -e "$llama_dir/.git" ]]; then
    git clone --depth 1 --branch b6138 https://github.com/ggml-org/llama.cpp.git "$llama_dir"
elif [[ "$(git -C "$llama_dir" rev-parse HEAD)" == 4762ad7316dcdec20016ab5985fb46a27902204d ]]; then
    git -C "$llama_dir" fetch --depth 1 origin refs/tags/b6138
    git -C "$llama_dir" checkout --detach "$llama_commit"
fi
if [[ "$(git -C "$llama_dir" rev-parse HEAD)" != "$llama_commit" ]]; then
    echo "Unexpected llama.cpp revision in $llama_dir (expected $llama_commit)" >&2
    exit 1
fi
