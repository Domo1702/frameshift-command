. "$PSScriptRoot\rust-env.ps1"
Set-Location (Split-Path -Parent $PSScriptRoot)
$signingDirectory = Join-Path (Get-Location) '.tools\update-signing'
$loadedLocalKey = $false
try {
    if (-not $env:TAURI_SIGNING_PRIVATE_KEY) {
        $keyPath = Join-Path $signingDirectory 'frameshift.key'
        $passwordPath = Join-Path $signingDirectory 'password.dpapi'
        if (-not (Test-Path -LiteralPath $keyPath) -or -not (Test-Path -LiteralPath $passwordPath)) {
            throw 'Updater signing key is required. Restore the existing signing files or provide TAURI_SIGNING_PRIVATE_KEY and TAURI_SIGNING_PRIVATE_KEY_PASSWORD. Do not generate a replacement key for existing clients.'
        }
        Add-Type -AssemblyName System.Security
        $env:TAURI_SIGNING_PRIVATE_KEY = $keyPath
        $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($passwordPath), $null, [Security.Cryptography.DataProtectionScope]::CurrentUser))
        $loadedLocalKey = $true
    }
    npm run desktop:build
    $buildExitCode = $LASTEXITCODE
} finally {
    if ($loadedLocalKey) {
        Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY
        Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD
    }
}
exit $buildExitCode
