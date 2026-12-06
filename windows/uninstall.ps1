<#
Removes Lightroom MCP Safe: the "lightroom" entry from Claude Desktop configs, the plugin from Lightroom's Modules folder,
and (with -Purge) the private folder %APPDATA%\lr-mcp-safe and the install folder.
Run:  powershell -NoProfile -ExecutionPolicy Bypass -File .\windows\uninstall.ps1 [-Purge] [-InstallDir DIR]
#>
param(
    [switch] $Purge,
    [string] $InstallDir = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Lightroom MCP Safe')
)
$ErrorActionPreference = 'Stop'

$targets = @()
$targets += @(Get-Item (Join-Path $env:APPDATA 'Claude\claude_desktop_config.json') -ErrorAction SilentlyContinue | ForEach-Object FullName)
$targets += @(Get-ChildItem "$env:LOCALAPPDATA\Claude-Data\*\claude_desktop_config.json" -ErrorAction SilentlyContinue | ForEach-Object FullName)
$targets += @(Get-ChildItem "$env:LOCALAPPDATA\Packages\Claude*\LocalCache\Roaming\Claude\claude_desktop_config.json" -ErrorAction SilentlyContinue | ForEach-Object FullName)
foreach ($f in ($targets | Select-Object -Unique)) {
    $cfg = Get-Content $f -Raw | ConvertFrom-Json
    if ($cfg.PSObject.Properties['mcpServers'] -and $cfg.mcpServers.PSObject.Properties['lightroom']) {
        Copy-Item $f ($f + '.bak-' + (Get-Date -Format yyyyMMddHHmmss))
        $cfg.mcpServers.PSObject.Properties.Remove('lightroom')
        [IO.File]::WriteAllText($f, ($cfg | ConvertTo-Json -Depth 20), (New-Object Text.UTF8Encoding $false))
        Write-Host "Removed lightroom entry from: $f"
    }
}

$plugin = Join-Path $env:APPDATA 'Adobe\Lightroom\Modules\lightroom-mcp-safe.lrplugin'
if (Test-Path $plugin) { Remove-Item -Recurse -Force $plugin; Write-Host "Removed plugin: $plugin" }

$home_ = Join-Path $env:APPDATA 'lr-mcp-safe'
if ($Purge) {
    if (Test-Path $home_) { Remove-Item -Recurse -Force $home_; Write-Host "Deleted $home_ (config, pairing key, audit log)." }
    if (Test-Path (Join-Path $InstallDir 'app')) { Remove-Item -Recurse -Force (Join-Path $InstallDir 'app'); Write-Host "Deleted $InstallDir\app." }
} elseif (Test-Path $home_) {
    Write-Host "Kept $home_. Run again with -Purge to delete the pairing key, config and audit log."
}
Write-Host 'Restart Lightroom Classic and Claude Desktop.'
