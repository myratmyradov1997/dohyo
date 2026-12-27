#!/bin/zsh
# Сборка: страницы внутрь, проверки, один исполняемый файл build/dohyo.
set -e
cd "${0:a:h}"
export PATH="$HOME/.blood/bin:$PATH"
python3 tools/pack.py
[[ "$1" == fast ]] || blood test
blood build -o build/dohyo
ls -lh build/dohyo | awk '{print $5, $9}'
