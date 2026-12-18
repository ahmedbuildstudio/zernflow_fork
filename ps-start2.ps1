# Kill any existing node processes on port 3000
Write-Host "Checking for existing processes..."
Get-Process | Where-Object { $_.ProcessName -eq "node" } | Stop-Process -Force -ErrorAction SilentlyContinue

# Set environment variables and start Next.js
Write-Host "Starting Next.js production server..."
$env:NEXT_PUBLIC_APP_URL = "https://0d19f0bd467aea86-58-65-220-116.serveousercontent.com"
$env:NEXT_PUBLIC_SITE_URL = "https://0d19f0bd467aea86-58-65-220-116.serveousercontent.com"
$env:PORT = "3000"
$env:NODE_ENV = "production"
Set-Location "D:\My_Data\Coding\Projects\Websites\Automations\Zernflow"
& npm run start
