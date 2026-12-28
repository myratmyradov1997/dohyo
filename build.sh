#!/bin/zsh
# Сборка: страницы внутрь, проверки, один исполняемый файл build/dohyo.
#   ./build.sh        с тестами
#   ./build.sh fast   без тестов
#   ./build.sh dist   ещё и папка dist/Дохё: общий файл для Apple Silicon и Intel и запуск двойным щелчком
set -e
cd "${0:a:h}"
export PATH="$HOME/.blood/bin:$PATH"

# Домашняя версия: нужен clang с целью wasm32 и wasm-ld (из Homebrew llvm+lld или Android NDK).
# Нет их — остаётся прошлый build/dohyo.wasm, а если нет и его, сервер собирается без страницы /home.
wasm() {
  local dir
  for dir in ${WASM_TOOLS:-} /opt/homebrew/opt/llvm/bin /opt/homebrew/share/android-commandlinetools/ndk/*/toolchains/llvm/prebuilt/darwin-x86_64/bin(N); do
    [[ -x "$dir/wasm-ld" && -x "$dir/clang" ]] || continue
    BLOOD_CPU=-mno-simd128 BLOOD_CC="$dir/clang" BLOOD_WASM_LD="$dir/wasm-ld" \
      blood build dohyo.home --target wasm32-unknown-unknown --emit cdylib --opt z -o build/dohyo.wasm
    return
  done
  echo "домашняя версия не пересобрана: нет clang для wasm32"
}
mkdir -p build
wasm
python3 tools/pack.py
[[ "$1" == fast ]] || blood test
blood build -o build/dohyo
# первый запуск нового файла macOS проверяет несколько секунд: пусть это случится здесь
build/dohyo missions > /dev/null
if [[ "$1" == dist ]]; then
  out="dist/Дохё"
  mkdir -p "$out"
  blood build --target macos-arm64 -o build/dohyo-arm64
  blood build --target macos-x64 -o build/dohyo-x64
  lipo -create build/dohyo-arm64 build/dohyo-x64 -output "$out/dohyo"
  codesign --force --sign - "$out/dohyo" 2>/dev/null
  cp tools/start.command "$out/Запустить Дохё.command"
  chmod +x "$out/Запустить Дохё.command"
  [[ -f build/home.html ]] && cp build/home.html "$out/Дохё дома.html"
  ls -lh "$out" | awk 'NR > 1 {print $5, $9, $10, $11}'
fi
