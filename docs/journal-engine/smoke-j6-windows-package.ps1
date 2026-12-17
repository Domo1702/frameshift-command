param(
    [Parameter(Mandatory=$true)][string]$Installer,
    [Parameter(Mandatory=$true)][switch]$DisposableAccount
)

$ErrorActionPreference = 'Stop'
if (!$DisposableAccount) { throw 'Run this package smoke in a disposable Windows account.' }
$package = (Resolve-Path -LiteralPath $Installer).Path
$product = 'FrameShift Command Preview'
if ([Diagnostics.FileVersionInfo]::GetVersionInfo($package).ProductName -ne $product) {
    throw 'The input is outside the combined Preview package identity.'
}
$key = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\' + $product
function Registered-Preview($hive) {
    foreach ($view in 'Registry64', 'Registry32') {
        $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey($hive, $view)
        try {
            $entry = $base.OpenSubKey($key)
            if ($null -ne $entry) {
                $entry.Dispose()
                return $true
            }
        } finally {
            $base.Dispose()
        }
    }
    return $false
}
if ((Registered-Preview 'CurrentUser') -or (Registered-Preview 'LocalMachine')) {
    throw 'The target account already has a Preview installation.'
}
$sandbox = Join-Path ([IO.Path]::GetTempPath()) ('frameshift-j6-install-' + [guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory -Path $sandbox)
$install = Join-Path $sandbox 'Preview'
$app = Join-Path $install 'frameshift-command.exe'
$uninstall = Join-Path $install 'uninstall.exe'
function Checked-Process($file, $arguments) {
    $job = Start-Process -FilePath $file -ArgumentList $arguments -WindowStyle Hidden -PassThru
    [void]$job.Handle
    if (!$job.WaitForExit(45000)) {
        Stop-Process -InputObject $job
        $job.WaitForExit()
        throw 'The package smoke process exceeded its deadline.'
    }
    if ($job.ExitCode -ne 0) { throw "Package smoke process exited with $($job.ExitCode)." }
}

$receipt = $null
try {
    Checked-Process $package @('/S',"/D=$install")
    if (!(Test-Path -LiteralPath $app) -or !(Test-Path -LiteralPath $uninstall)) {
        throw 'The installer did not populate the requested Preview directory.'
    }
    if (!(Test-Path -LiteralPath (Join-Path $install 'tactical-hud/frameshift-tactical-hud.exe'))) {
        throw 'The installed Preview is missing its native HUD helper.'
    }
    node scripts/verify-preview-resources.mjs $install
    if ($LASTEXITCODE -ne 0) { throw 'Installed Preview resources failed verification.' }
    $receipt = @{
        product = $product
        appVersion = [Diagnostics.FileVersionInfo]::GetVersionInfo($app).ProductVersion
        sha256 = (Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash
        authenticode = (Get-AuthenticodeSignature -FilePath $package).Status.ToString()
        bytes = (Get-Item -LiteralPath $package).Length
        installed = $true
        resources = 'verified'
        perUserRegistration = (Registered-Preview 'CurrentUser')
    }
} finally {
    if (Test-Path -LiteralPath $uninstall) {
        Checked-Process $uninstall @('/S')
    }
}

for ($attempt = 0; (Test-Path -LiteralPath $app) -and $attempt -lt 20; $attempt++) {
    Start-Sleep -Milliseconds 250
}
if ((Test-Path -LiteralPath $app) -or (Registered-Preview 'CurrentUser')) {
    throw 'The smoke install or its per-user registration is still present.'
}
$receipt.uninstalled = $true
$receipt | ConvertTo-Json -Compress
if (!$receipt.perUserRegistration) {
    throw 'The per-user Preview registration is missing.'
}
