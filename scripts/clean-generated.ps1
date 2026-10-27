param([switch]$Apply, [switch]$IncludeBuildCache, [switch]$KeepDiagnostics)
$ErrorActionPreference = 'Stop'
$workspace = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$toolRoot = Join-Path $workspace '.tools'
$config = Get-Content -LiteralPath (Join-Path $workspace 'src-tauri/tauri.preview.conf.json') -Raw | ConvertFrom-Json
$installer = "$($config.productName)_$($config.version)_x64-setup.exe"
$kept = @('cargo', 'coriolis', 'coriolis-data', 'update-signing')
if ($KeepDiagnostics) { $kept += 'renderer-recovery' }
$targets = [Collections.Generic.List[string]]::new()
$skipped = [Collections.Generic.List[string]]::new()
function Assert-WorkspaceTarget([string]$candidate) {
    $full = [IO.Path]::GetFullPath($candidate)
    if (-not $full.StartsWith($workspace + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw "Outside workspace: $full" }
    $relative = $full.Substring($workspace.Length + 1)
    if ($relative -match '^(\.git|\.agents|\.codex|node_modules|data|public|src|docs)([\\/]|$)') { throw "Protected source/data path: $relative" }
    $part = $full
    while ($part -ne $workspace) {
        if ((Get-Item -LiteralPath $part -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked target: $part" }
        $part = Split-Path -Parent $part
    }
    return $full
}
function Add-CleanupTarget([string]$candidate) {
    if (-not (Test-Path -LiteralPath $candidate)) { return }
    $full = Assert-WorkspaceTarget $candidate
    $item = Get-Item -LiteralPath $full -Force
    if ($item.PSIsContainer) {
        $special = Get-ChildItem -LiteralPath $full -Recurse -Force -Directory -ErrorAction Stop |
            Where-Object { $_.Name -eq '.git' -or ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } | Select-Object -First 1
        if ($special -or (Test-Path -LiteralPath (Join-Path $full '.git'))) { $skipped.Add($full); return }
    }
    $targets.Add($full)
}
if (Test-Path -LiteralPath $toolRoot) {
    foreach ($item in Get-ChildItem -LiteralPath $toolRoot -Force) {
        if ($kept -contains $item.Name) { continue }
        if ($item.Name -eq 'preview') {
            foreach ($entry in Get-ChildItem -LiteralPath $item.FullName -Force) {
                if ($entry.Name -eq 'FrameShift-Command-Preview.exe') { continue }
                if ($entry.Name -eq 'delivery') {
                    foreach ($package in Get-ChildItem -LiteralPath $entry.FullName -Force) {
                        if ($package.Name -ne $installer) { Add-CleanupTarget $package.FullName }
                    }
                } else { Add-CleanupTarget $entry.FullName }
            }
        } else { Add-CleanupTarget $item.FullName }
    }
}
foreach ($name in @('test-results','playwright-report','dist','dist-preview','tsconfig.tsbuildinfo')) { Add-CleanupTarget (Join-Path $workspace $name) }
if ($IncludeBuildCache) { Add-CleanupTarget (Join-Path $workspace 'src-tauri/target') }
$bytes = 0L; $files = 0L
foreach ($full in $targets) {
    $item = Get-Item -LiteralPath $full -Force
    if ($item.PSIsContainer) {
        $measure = Get-ChildItem -LiteralPath $full -Recurse -File -Force | Measure-Object -Property Length -Sum
        $bytes += [long]$measure.Sum; $files += $measure.Count
    } else { $bytes += $item.Length; $files++ }
}
$failures = [Collections.Generic.List[string]]::new()
if ($Apply) {
    foreach ($full in $targets) {
        $verified = Assert-WorkspaceTarget $full
        try { Remove-Item -LiteralPath $verified -Recurse -Force -ErrorAction Stop }
        catch { $failures.Add("$verified : $($_.Exception.Message)") }
    }
}
$report = [ordered]@{ applied=[bool]$Apply; date=(Get-Date).ToUniversalTime().ToString('o');
    workspace=$workspace; plannedBytes=$bytes; plannedFiles=$files; targets=@($targets);
    preserved=@('Source, bundled assets, tracked QA evidence and dependencies','User journals and installed app databases/preferences/WebView data','Signing keys and Rust/catalog tools',"Current combined Preview executable and $installer");
    skipped=@($skipped); failures=@($failures) }
$reportPath = Join-Path $toolRoot 'cleanup-result.json'
[IO.Directory]::CreateDirectory((Split-Path -Parent $reportPath)) | Out-Null
$report | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $reportPath -Encoding utf8
[pscustomobject]@{Applied=[bool]$Apply;Targets=$targets.Count;PlannedGiB=[Math]::Round($bytes/1GB,2);Files=$files;Skipped=$skipped.Count;Failures=$failures.Count;Report=$reportPath} | ConvertTo-Json -Compress
if ($failures.Count -gt 0) { throw 'Some generated files could not be removed; see cleanup report.' }
