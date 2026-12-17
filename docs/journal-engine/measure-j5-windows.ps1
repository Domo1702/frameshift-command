param(
    [Parameter(Mandatory=$true)][string]$TestBinary,
    [Parameter(Mandatory=$true)][string]$Receipt,
    [string[]]$Cases = @('multi-year','multi-year','multi-year','single','eco','performance','constrained')
)

$ErrorActionPreference = 'Stop'
$binary = (Resolve-Path -LiteralPath $TestBinary).Path
$destination = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Receipt)
$run = Join-Path ([IO.Path]::GetTempPath()) ('frameshift-j5-' + [guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory -Path $run)
$before = $env:FRAMESHIFT_J5_CASE
$receipts = [Collections.Generic.List[object]]::new()
try {
    foreach ($case in $Cases) {
        $env:FRAMESHIFT_J5_CASE = $case
        $stdout = Join-Path $run 'stdout.txt'
        $stderr = Join-Path $run 'stderr.txt'
        $probe = Start-Process -FilePath $binary -ArgumentList @('--exact','journal_scheduler::benchmark::measure_scheduler_and_history','--ignored','--nocapture') -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
        [void]$probe.Handle
        $cpuMs = 0.0
        $peakBytes = 0L
        while (!$probe.WaitForExit(50)) {
            $probe.Refresh()
            try {
                $cpuMs = [Math]::Max($cpuMs, $probe.TotalProcessorTime.TotalMilliseconds)
                $peakBytes = [Math]::Max($peakBytes, $probe.PeakWorkingSet64)
            } catch [System.InvalidOperationException] {
                if (!$probe.HasExited) { throw }
            }
        }
        $probe.WaitForExit()
        if ($probe.ExitCode -ne 0) {
            Get-Content -LiteralPath $stdout,$stderr
            throw "J5 probe failed for $case"
        }
        $json = Get-Content -Encoding UTF8 -LiteralPath $stdout | Where-Object { $_ -match '^\{' } | Select-Object -First 1
        if (!$json) { throw "Missing J5 probe result for $case" }
        $sample = $json | ConvertFrom-Json
        $sample | Add-Member -NotePropertyName 'process_cpu_sampled_ms' -NotePropertyValue $cpuMs
        $sample | Add-Member -NotePropertyName 'process_peak_working_set_sampled_bytes' -NotePropertyValue $peakBytes
        $receipts.Add($sample)
        [IO.File]::WriteAllText($destination, (ConvertTo-Json -InputObject $receipts.ToArray() -Depth 10) + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
        Write-Output ("{0} {1:N1} ms" -f $case, $sample.full_import_ms)
    }
} finally {
    $env:FRAMESHIFT_J5_CASE = $before
    foreach ($name in @('stdout.txt', 'stderr.txt')) {
        $file = Join-Path $run $name
        if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
    }
    Remove-Item -LiteralPath $run
}
