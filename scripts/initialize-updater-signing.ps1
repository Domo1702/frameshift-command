$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$signingDirectory = Join-Path $projectRoot '.tools\update-signing'
$keyPath = Join-Path $signingDirectory 'frameshift.key'
$passwordPath = Join-Path $signingDirectory 'password.dpapi'
New-Item -ItemType Directory -Force -Path $signingDirectory | Out-Null
if (Test-Path -LiteralPath $keyPath) { throw 'Signing key already exists. Preserve it; do not replace the key used by installed clients.' }
Add-Type -AssemblyName System.Security
$password = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$protectedPassword = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($password), $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
[IO.File]::WriteAllBytes($passwordPath, $protectedPassword)
Push-Location $projectRoot
try {
    & node node_modules/@tauri-apps/cli/tauri.js signer generate --ci --password $password --write-keys $keyPath | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Signing key generation failed.' }
    $accountSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    & icacls.exe $keyPath /inheritance:r /grant:r "*${accountSid}:(F)" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not restrict signing key access.' }
    & icacls.exe $passwordPath /inheritance:r /grant:r "*${accountSid}:(F)" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not restrict signing password access.' }
    Write-Output 'Signing key created in ignored .tools/update-signing; password protected for the current Windows user.'
} finally { $password = $null; Pop-Location }
