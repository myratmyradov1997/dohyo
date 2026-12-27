#!/bin/zsh
# Сборка: страницы внутрь, проверки, один исполняемый файл build/dohyo.
#   ./build.sh        с тестами
#   ./build.sh fast   без тестов
#   ./build.sh dist   ещё и папка dist/Дохё: общий файл для Apple Silicon и Intel и запуск двойным щелчком
set -e
cd "${0:a:h}"
export PATH="$HOME/.blood/bin:$PATH"
python3 tools/pack.py
[[ "$1" == fast ]] || blood test
blood build -o build/dohyo
if [[ "$1" == dist ]]; then
  out="dist/Дохё"
  mkdir -p "$out"
  blood build --target macos-arm64 -o build/dohyo-arm64
  blood build --target macos-x64 -o build/dohyo-x64
  lipo -create build/dohyo-arm64 build/dohyo-x64 -output "$out/dohyo"
  codesign --force --sign - "$out/dohyo" 2>/dev/null
  cp tools/start.command "$out/Запустить Дохё.command"
  chmod +x "$out/Запустить Дохё.command"
  ls -lh "$out" | awk 'NR > 1 {print $5, $9, $10, $11}'
fi
