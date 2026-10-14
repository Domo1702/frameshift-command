$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\rust-env.ps1"
Set-Location (Split-Path -Parent $PSScriptRoot)
$previousVersion = $env:FRAMESHIFT_PREVIEW_VERSION
try {
    $env:FRAMESHIFT_PREVIEW_VERSION = '0.4.0-preview.1'
    npm run tauri -- build --features preview --config src-tauri/tauri.materials-preview.conf.json --ci
    if ($LASTEXITCODE -ne 0) { throw 'Materials preview build failed' }
    $outputDirectory = Join-Path (Get-Location) '.tools\materials-build'
    New-Item -ItemType Directory -Force -Path $outputDirectory | Out-Null
    Copy-Item -LiteralPath 'src-tauri\target\release\frameshift-command.exe' -Destination (Join-Path $outputDirectory 'FrameShift-Command-Materials-Preview.exe')
    Get-ChildItem -LiteralPath 'src-tauri\target\release\bundle\nsis' -Filter '*0.4.0-preview.1*setup.exe' | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $outputDirectory }
} finally {
    if ($null -eq $previousVersion) { Remove-Item Env:FRAMESHIFT_PREVIEW_VERSION -ErrorAction SilentlyContinue } else { $env:FRAMESHIFT_PREVIEW_VERSION = $previousVersion }
}
