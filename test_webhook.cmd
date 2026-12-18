@echo off
echo {"x":1} > body.json
curl.exe -sS -X POST -H "Content-Type: application/json" -d @body.json http://localhost:3000/api/webhooks/late