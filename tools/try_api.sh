#!/bin/zsh
# Быстрая проверка живого сервера: tools/try_api.sh [порт]. Поднимает свой экземпляр во временной папке.
cd "${0:a:h}/.."
port=${1:-8091}; dir=tmp/data; B=http://127.0.0.1:$port
rm -rf $dir
build/dohyo serve $port $dir > tmp/server.log 2>&1 &
pid=$!
sleep 1
sed 's/#[0-9]*/#PIN/; s/учителя [0-9]*/учителя PIN/' tmp/server.log
curl -s $B/api/meta | head -c 200; echo
curl -s -XPOST $B/api/join -d '{"name":"Тест","group":"7А"}' > tmp/me.json; head -c 300 tmp/me.json; echo
T=$(python3 -c "import json;print(json.load(open('tmp/me.json'))['token'])")
curl -s -XPOST $B/api/mission/0 -H "X-Token: $T" -d '{"code":"forward(50)\nwait(0.85)\nstop()\n"}' -w '\n%{time_total} с, %{size_download} байт\n' | cut -c1-420
curl -s -XPOST $B/api/fight -H "X-Token: $T" -d '{"code":"while True:\n    forward(100)\n","foe":"bot:0"}' -w '\n%{time_total} с, %{size_download} байт\n' | cut -c1-420
curl -s $B/api/class -w ' %{http_code}\n'
sleep 3
cat $dir/журнал.csv; ls $dir
kill -INT $pid; wait $pid; echo "код выхода $?"
