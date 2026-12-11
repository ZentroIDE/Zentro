# Load env from frontend/.env first, then root .env / .env.txt
$repoRoot    = Split-Path $PSScriptRoot -Parent
$frontendDir = Join-Path $repoRoot 'frontend'

& (Join-Path $PSScriptRoot 'load-dotenv.ps1') -Paths @(
    (Join-Path $frontendDir '.env'),
    (Join-Path $repoRoot '.env'),
    (Join-Path $repoRoot '.env.txt')
)

# Wails runs `frontend:dev:watcher` (npm run dev = vite) itself and
# auto-discovers its URL from the Vite output (wails.json's
# frontend:dev:serverUrl: "auto") - starting a second Vite process here
# ourselves would just race it for the port ("Port 5173 is already in use").
wails dev -tags dev
