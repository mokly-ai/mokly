# Move Cargo and npm writes to the runner's local disk.
# The network system disk writes small files several times slower.
# Junctions above the cache roots preserve the paths and cache keys.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false

if ((Split-Path -Qualifier $env:RUNNER_TEMP) -eq $env:SystemDrive) {
    Write-Output '::notice::Runner temp is on the system disk. Using the image paths.'
    exit 0
}

function Move-DirectoryToLocalDisk([string]$source, [string]$destination, [switch]$keepNpmPrefix) {
    $backup = "$source-local-disk-backup"
    $sourceRenamed = $false
    $prefixMoved = $false

    try {
        if ($keepNpmPrefix) {
            $prefix = Join-Path $source 'prefix'
            $imagePrefix = "$source-prefix"
            if (Get-ChildItem -LiteralPath $source -Force | Where-Object { $_.Name -notin 'cache', 'prefix' }) {
                throw "$source contains entries other than cache and prefix."
            }
            if (Test-Path -LiteralPath $imagePrefix) {
                throw "$imagePrefix already exists."
            }
            Move-Item -LiteralPath $prefix -Destination $imagePrefix
            $prefixMoved = $true
        }

        New-Item -ItemType Directory -Path $destination | Out-Null
        robocopy.exe $source $destination /E /R:0 /W:0 /NFL /NDL /NJH /NJS /NP
        if ($LASTEXITCODE -ge 8) {
            throw "Robocopy exited with code $LASTEXITCODE."
        }
        Rename-Item -LiteralPath $source -NewName (Split-Path -Leaf $backup)
        $sourceRenamed = $true
        New-Item -ItemType Junction -Path $source -Target $destination | Out-Null
        if ($prefixMoved) {
            New-Item -ItemType Junction -Path (Join-Path $destination 'prefix') -Target $imagePrefix | Out-Null
        }
    } catch {
        Write-Output "::warning::Could not move $source. $_"
        try {
            if ($sourceRenamed) {
                if (Test-Path -LiteralPath $source) {
                    [IO.Directory]::Delete($source)
                }
                Rename-Item -LiteralPath $backup -NewName (Split-Path -Leaf $source)
            }
            if ($prefixMoved) {
                Move-Item -LiteralPath $imagePrefix -Destination $prefix
            }
        } catch {
            Write-Output "::warning::Could not restore $source. $_"
        }
        return
    }

    try {
        Remove-Item -LiteralPath $backup -Recurse -Force
    } catch {
        Write-Output "::warning::Could not remove the backup at $backup. $_"
    }
    Write-Output "Moved $source to $destination."
}

$localRoot = Join-Path $env:RUNNER_TEMP 'local-disk'
if ([string]::IsNullOrEmpty($env:npm_config_prefix)) {
    Write-Output '::warning::The runner image sets no npm prefix. Keeping its npm setup.'
} else {
    try {
        $npmGlobal = Join-Path $localRoot 'npm-global'
        $npmGlobalEtc = Join-Path $npmGlobal 'etc'
        New-Item -ItemType Directory -Path $npmGlobalEtc -Force | Out-Null
        $imageConfig = Join-Path $env:npm_config_prefix 'etc\npmrc'
        if (Test-Path -LiteralPath $imageConfig -PathType Leaf) {
            # npm reads global config from its prefix. This copy keeps the image's download cache path.
            Copy-Item -LiteralPath $imageConfig -Destination (Join-Path $npmGlobalEtc 'npmrc')
        }
        Add-Content -LiteralPath $env:GITHUB_ENV -Encoding utf8 -Value "npm_config_prefix=$npmGlobal"
        Write-Output "Set the global npm prefix to $npmGlobal."
    } catch {
        Write-Output "::warning::Could not move the global npm prefix. $_"
    }
}

Move-DirectoryToLocalDisk (Join-Path $env:USERPROFILE '.cargo') (Join-Path $localRoot 'cargo-home')
Move-DirectoryToLocalDisk 'C:\npm' (Join-Path $localRoot 'npm') -KeepNpmPrefix
exit 0
