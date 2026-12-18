@echo off
set URL=https://437e26594cb8c6db-58-65-220-116.serveousercontent.com

echo Testing webhook...
curl.exe -sS -X POST -H "Content-Type: application/json" -d "{\"test\":true}" "%URL%/api/webhooks/late"

echo.
echo Testing login page...
curl.exe -sS -o NUL -w "login=%{http_code}\n" --max-time 30 "%URL%/login"

echo.
echo Testing homepage...
curl.exe -sS -o NUL -w "home=%{http_code}\n" --max-time 30 "%URL%/"

echo.
echo Testing sync endpoint...
curl.exe -sS -o NUL -w "sync=%{http_code}\n" --max-time 30 -X POST "%URL%/api/v1/channels/sync"
