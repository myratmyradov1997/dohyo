#!/bin/zsh
# Запуск турнира двойным щелчком: поднимает сервер и открывает страницу учителя.
cd "${0:a:h}"
port=8080
while nc -z 127.0.0.1 $port 2>/dev/null; do port=$((port + 1)); done
rm -f dohyo-data/адрес-учителя.txt
{
  for i in {1..400}; do
    nc -z 127.0.0.1 $port 2>/dev/null && [[ -f dohyo-data/адрес-учителя.txt ]] && break
    sleep 0.1
  done
  [[ -f dohyo-data/адрес-учителя.txt ]] && open "$(cat dohyo-data/адрес-учителя.txt)"
} &
./dohyo serve $port dohyo-data
