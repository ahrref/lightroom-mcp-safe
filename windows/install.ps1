<#
Lightroom MCP Safe - Windows installer (no administrator rights, no downloads, no telemetry).
What it does:
  1. Checks Node.js 20+ and builds the server if build\ is missing (the release zip already contains build\).
  2. Copies the server to an install folder (default: Documents\Lightroom MCP Safe\app) so the zip can be deleted.
  3. Runs setup: creates %APPDATA%\lr-mcp-safe (config, pairing key, allowed folders).
  4. Copies the plugin to %APPDATA%\Adobe\Lightroom\Modules\, where Lightroom Classic loads it automatically.
  5. Adds a "lightroom" entry to every Claude Desktop config it finds (backup first).
Run:  powershell -NoProfile -ExecutionPolicy Bypass -File .\windows\install.ps1 [-Media DIR] [-Output DIR] [-InstallDir DIR] [-ApproveWrites] [-BulkThreshold N]
#>
param(
    [string[]] $Media = @(),
    [string[]] $Output = @(),
    [string] $InstallDir = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Lightroom MCP Safe'),
    [switch] $ApproveWrites,
    [int] $BulkThreshold = 0
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) { throw 'Node.js 20 or newer is required (https://nodejs.org). Install it, reopen the terminal and run this script again.' }
$major = [int](node -p "process.versions.node.split('.')[0]")
if ($major -lt 20) { throw "Node.js 20 or newer is required (found $(node -v))." }

if (-not (Test-Path (Join-Path $root 'build\server.js'))) {
    if (-not (Test-Path (Join-Path $root 'package.json'))) { throw "build\server.js not found and no package.json to build from." }
    Write-Host 'Building (npm ci --ignore-scripts && npm run build)...'
    Push-Location $root
    try {
        npm ci --ignore-scripts
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'npm run build failed.' }
    } finally { Pop-Location }
}

# 2. Stable install folder.
$app = Join-Path $InstallDir 'app'
New-Item -ItemType Directory -Force $app | Out-Null
foreach ($f in @('server.js', 'setup.js', 'package.json')) { Copy-Item -Force (Join-Path $root "build\$f") (Join-Path $app $f) }
$server = Join-Path $app 'server.js'

# 3. Setup: folders and pairing key. Arguments are passed through verbatim (no shell interpolation).
$setupArgs = @((Join-Path $app 'setup.js'))
foreach ($d in $Media)  { $setupArgs += @('--media', $d) }
foreach ($d in $Output) { $setupArgs += @('--output', $d) }
if ($ApproveWrites) { $setupArgs += '--approve-writes' }
if ($BulkThreshold -gt 0) { $setupArgs += @('--bulk-threshold', [string]$BulkThreshold) }
Push-Location $InstallDir
try {
    $setupOut = & node @setupArgs
    if ($LASTEXITCODE -ne 0) { throw 'setup failed.' }
} finally { Pop-Location }

# 4. Lightroom Classic loads every .lrplugin in its Modules folder at start-up.
$modules = Join-Path $env:APPDATA 'Adobe\Lightroom\Modules'
New-Item -ItemType Directory -Force $modules | Out-Null
$pluginDst = Join-Path $modules 'lightroom-mcp-safe.lrplugin'
if (Test-Path $pluginDst) { Remove-Item -Recurse -Force $pluginDst }
Copy-Item -Recurse (Join-Path $root 'build\plugin\lightroom-mcp-safe.lrplugin') $pluginDst

# 5. Claude Desktop config files: different builds read different locations.
$targets = @()
$a = Join-Path $env:APPDATA 'Claude\claude_desktop_config.json'
if (Test-Path $a) { $targets += $a }
$targets += @(Get-ChildItem "$env:LOCALAPPDATA\Claude-Data\*\claude_desktop_config.json" -ErrorAction SilentlyContinue | ForEach-Object FullName)
$targets += @(Get-ChildItem "$env:LOCALAPPDATA\Packages\Claude*\LocalCache\Roaming\Claude\claude_desktop_config.json" -ErrorAction SilentlyContinue | ForEach-Object FullName)
if ($targets.Count -eq 0) { New-Item -ItemType Directory -Force (Split-Path $a) | Out-Null; $targets = @($a) }

foreach ($f in ($targets | Select-Object -Unique)) {
    if (Test-Path $f) {
        Copy-Item $f ($f + '.bak-' + (Get-Date -Format yyyyMMddHHmmss))
        $cfg = Get-Content $f -Raw | ConvertFrom-Json
    } else { $cfg = [pscustomobject]@{} }
    if (-not $cfg.PSObject.Properties['mcpServers']) {
        $cfg | Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{})
    }
    $entry = [pscustomobject]@{ command = 'node'; args = @($server) }
    $cfg.mcpServers | Add-Member -NotePropertyName 'lightroom' -NotePropertyValue $entry -Force
    [IO.File]::WriteAllText($f, ($cfg | ConvertTo-Json -Depth 20), (New-Object Text.UTF8Encoding $false))
    Write-Host "Updated: $f"
}

Write-Host ''
Write-Host '================ Lightroom MCP Safe installed ================'
Write-Host ($setupOut -join "`n")
Write-Host ''
Write-Host "Server: $server"
Write-Host "Plugin: $pluginDst"
Write-Host ''
Write-Host 'Next steps:'
Write-Host '1. Quit Claude Desktop completely (tray icon > Quit) and open it again.'
Write-Host '2. Quit Lightroom Classic and open it again (it loads the plugin from the Modules folder automatically).'
Write-Host '3. In Lightroom: File > Plug-in Extras > Start accepting AI requests (needed after every Lightroom start).'
Write-Host '4. In Claude ask: "run lr_status" - it should report ready: true.'
