#!/bin/bash
cd "$(dirname "$0")"
python3 -m http.server 8000 >/tmp/klasna-staya-plus.log 2>&1 &
SERVER_PID=$!
sleep 1
open "http://localhost:8000"
echo "Класна стая+ работи на http://localhost:8000"
echo "Затвори този прозорец или натисни Ctrl+C, за да спреш сървъра."
wait $SERVER_PID
