param(
    [ValidateSet('Quick', 'Full', 'Preview')]
    [string]$Mode = 'Full'
)

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    Write-Host ">> $Program $($Arguments -join ' ')"
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program failed with exit code $LASTEXITCODE"
    }
}

if ($Mode -eq 'Preview') {
    Invoke-Checked npm.cmd @('run', 'i18n:check')
    Invoke-Checked npm.cmd @('run', 'desktop:preview')
    exit 0
}

Invoke-Checked npm.cmd @('run', 'i18n:check')
Invoke-Checked node.exe @('--test', 'scripts/i18n.test.mjs')
Invoke-Checked npm.cmd @('run', 'format:check')
Invoke-Checked npm.cmd @('run', 'check')
$previousNodeOptions = $env:NODE_OPTIONS
try {
    $env:NODE_OPTIONS = '--max-old-space-size=4096'
    Invoke-Checked npm.cmd @('run', 'lint')
} finally {
    $env:NODE_OPTIONS = $previousNodeOptions
}
Invoke-Checked npm.cmd @('test')
Invoke-Checked cargo.exe @('fmt', '--manifest-path', 'src-tauri/Cargo.toml', '--check')

if ($Mode -eq 'Full') {
    Invoke-Checked npm.cmd @('audit', '--audit-level=moderate')
    Invoke-Checked npm.cmd @('run', 'build')
    Invoke-Checked cargo.exe @('clippy', '--locked', '--manifest-path', 'src-tauri/Cargo.toml', '--all-targets', '--all-features', '--', '-D', 'warnings')
    Invoke-Checked cargo.exe @('test', '--locked', '--manifest-path', 'src-tauri/Cargo.toml', '--all-features')
    Invoke-Checked npm.cmd @('run', 'test:ui')
    Write-Host 'Review generated TypeScript changes; CI verifies a clean regeneration.'
    Invoke-Checked git.exe @('status', '--short', '--', 'src/lib/generated')
}

Write-Host "Local $Mode verification completed."
