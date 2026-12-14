# Windows PowerShell 5.1. Preview by default; -Apply explicitly enables pruning.
[CmdletBinding()]
param(
    [string]$BackupDirectory = (Join-Path $env:LOCALAPPDATA 'DrawOff\PrivateBackups'),
    [switch]$Apply
)

. (Join-Path $PSScriptRoot 'Preview-DrawOffBackupRetention.ps1') -BackupDirectory $BackupDirectory

function Invoke-DrawOffBackupRetention {
    param([string]$Directory, [bool]$ApplyChanges = $false)
    $ErrorActionPreference = 'Stop'
    $root = [IO.Path]::GetFullPath($Directory)
    $item = Get-Item -LiteralPath $root
    if (!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Backup root must be an ordinary directory.'
    }
    $lock = [IO.File]::Open((Join-Path $root '.retrieval.lock'),
        [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
    try {
        # Plan and checksum verification happen under the same lock as deletion.
        $plan = @(Get-DrawOffBackupRetentionPlanCore -Directory $root)
        $keepers = @($plan | Where-Object Disposition -eq 'KeepDaily')
        $candidates = @($plan | Where-Object Disposition -eq 'Candidate')
        if ($candidates.Count -gt 0 -and $keepers.Count -eq 0) {
            throw 'No verified daily recovery point; pruning refused.'
        }
        $removed = @()
        if ($ApplyChanges) {
            foreach ($candidate in $candidates) {
                if ($candidate.Name -cnotmatch '^draw-off-[0-9]{8}T[0-9]{6}Z\.dump\.gpg$') {
                    throw 'Unexpected deletion candidate name.'
                }
                $archive = Join-Path $root $candidate.Name
                $manifest = "$archive.sha256"
                foreach ($path in @($archive, $manifest)) {
                    $file = Get-Item -LiteralPath $path
                    if ($file.DirectoryName -ne $root -or $file.PSIsContainer -or
                        ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                        throw 'Unexpected deletion target; pruning stopped.'
                    }
                }
                # A partial failure leaves an unmanaged archive, not a dangling manifest.
                Remove-Item -LiteralPath $manifest -ErrorAction Stop
                Remove-Item -LiteralPath $archive -ErrorAction Stop
                $removed += $candidate.Name
            }
        }
        [PSCustomObject]@{
            Applied = $ApplyChanges; KeptDailyPoints = $keepers.Count
            Candidates = $candidates.Count; RemovedPairs = $removed; Plan = $plan
        }
    } finally { $lock.Dispose() }
}

if ($MyInvocation.InvocationName -ne '.') {
    try {
        $result = Invoke-DrawOffBackupRetention -Directory $BackupDirectory -ApplyChanges ([bool]$Apply)
        $result.Plan | Select-Object Name, UtcDate, Disposition | Format-Table -AutoSize
        if ($result.Applied) {
            "Retention applied: $($result.KeptDailyPoints) daily point(s) retained; $($result.RemovedPairs.Count) older pair(s) removed."
        } else {
            "Preview only: $($result.KeptDailyPoints) daily point(s); $($result.Candidates) candidate pair(s). Nothing deleted."
        }
    } catch {
        Write-Error -Message $_.Exception.Message -ErrorAction Continue
        exit 1
    }
}
