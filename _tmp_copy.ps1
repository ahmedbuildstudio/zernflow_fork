$ErrorActionPreference='Stop'
$root = Get-Location
$tmp = Join-Path $env:TEMP ("zernflow-vercel-audit-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

# tracked modified/staged-safe set: tracked files + selected untracked files needed for build; exclude secrets/local artifacts
$tracked = git ls-files
$extra = @(
 'app/api/v1/settings/ai-provider/route.ts',
 'app/api/v1/settings/ai-provider/models/route.ts',
 'app/api/v1/settings/zernio-keys/route.ts',
 'app/api/v1/settings/zernio-keys/test/route.ts',
 'app/setup/page.tsx',
 'lib/ai-provider.ts',
 'lib/channel-view.ts',
 'lib/crypto.ts',
 'lib/public-url.ts',
 'lib/supabase/env.ts',
 'lib/types/settings.ts',
 'lib/zernio-keys.ts',
 'lib/zernio-sync.ts',
 'supabase/migrations/00018_workspace_ai_provider.sql',
 'supabase/migrations/00019_workspace_zernio_keys.sql',
 'supabase/migrations/00020_linkedin_tiktok_channel_platform.sql'
)
$exclude = @('.env','_patch_engine.py')
$all = @($tracked) + @($extra) | Sort-Object -Unique | Where-Object { $exclude -notcontains $_ }
foreach($f in $all){
  if(-not (Test-Path -LiteralPath $f)) { throw "missing $f" }
  $dest = Join-Path $tmp $f
  $destDir = Split-Path -Parent $dest
  New-Item -ItemType Directory -Force -Path $destDir | Out-Null
  Copy-Item -LiteralPath $f -Destination $dest -Force
}
# also copy package-lock? it's tracked
# sanity: ensure no .env copied
if(Test-Path -LiteralPath (Join-Path $tmp '.env')){ throw '.env copied' }
"TMP=$tmp"
"FILES=$($all.Count)"
