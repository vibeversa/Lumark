[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$Version = "",

    [Parameter(Mandatory = $false)]
    [string]$OutputPath = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# Expected official Microsoft Partner Center identity values
$ExpectedIdentityName          = "Mehrivan.Lumark"
$ExpectedPublisher             = "CN=C827BB19-D2E2-43B4-AEE7-ED694E328067"
$ExpectedPublisherDisplayName  = "Mehrivan"
$ExpectedApplicationId         = "Lumark"
$ExpectedExecutable            = "Lumark.exe"
$ExpectedArchitecture          = "x64"

$RequiredAssets = @(
    "StoreLogo.png",
    "Square44x44Logo.png",
    "Square150x150Logo.png",
    "Wide310x150Logo.png",
    "SplashScreen.png"
)

function Resolve-MakeAppx {
    $cmd = Get-Command "MakeAppx.exe" -ErrorAction SilentlyContinue
    if ($null -ne $cmd -and (Test-Path -LiteralPath $cmd.Source -PathType Leaf)) {
        return $cmd.Source
    }

    $sdkRoots = @()
    if (-not [string]::IsNullOrWhiteSpace(${env:ProgramFiles(x86)})) {
        $sdkRoots += Join-Path ${env:ProgramFiles(x86)} "Windows Kits\10\bin"
    }
    $defaultSdkRoot = "C:\Program Files (x86)\Windows Kits\10\bin"
    if ($sdkRoots -notcontains $defaultSdkRoot) {
        $sdkRoots += $defaultSdkRoot
    }

    foreach ($binRoot in $sdkRoots) {
        if (-not (Test-Path -LiteralPath $binRoot -PathType Container)) {
            continue
        }
        $candidates = Get-ChildItem -LiteralPath $binRoot -Directory -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -match '^10\.\d+\.\d+\.\d+$' } |
            Sort-Object { [version]$_.Name } -Descending

        foreach ($dir in $candidates) {
            $exePath = Join-Path $dir.FullName "x64\MakeAppx.exe"
            if (Test-Path -LiteralPath $exePath -PathType Leaf) {
                return $exePath
            }
        }
    }

    throw "Unable to locate MakeAppx.exe in PATH or standard Windows SDK directories (Windows Kits\10\bin\10.*\x64\MakeAppx.exe). Install the Windows 10/11 SDK."
}

function Resolve-PackageVersion {
    param(
        [string]$ExplicitVersion,
        [string]$ConfigPath
    )

    $raw = $ExplicitVersion.Trim()
    if ([string]::IsNullOrWhiteSpace($raw)) {
        if (-not (Test-Path -LiteralPath $ConfigPath -PathType Leaf)) {
            throw "No -Version provided and config file not found: $ConfigPath"
        }

        $inInfoSection = $false
        $matchesFound = @()
        foreach ($line in Get-Content -LiteralPath $ConfigPath -Encoding UTF8) {
            if ($line -match '^info:\s*(#.*)?$') {
                $inInfoSection = $true
                continue
            }
            if ($inInfoSection -and $line -match '^\S') {
                $inInfoSection = $false
            }
            if ($inInfoSection -and $line -match '^\s+version:\s*"?([^"#\s]+)"?\s*(#.*)?$') {
                $matchesFound += $Matches[1]
            }
        }

        if ($matchesFound.Count -ne 1) {
            throw "Could not uniquely determine info.version from $ConfigPath (found $($matchesFound.Count) match(es)). Pass -Version explicitly."
        }
        $raw = $matchesFound[0]
        Write-Host "[MSIX] Derived version '$raw' from build/config.yml (info.version)."
    } else {
        Write-Host "[MSIX] Using explicit version '$raw'."
    }

    $raw = $raw -replace '^v', ''
    if ($raw -match '^(\d+)\.(\d+)\.(\d+)$') {
        $fourPart = "$raw.0"
        Write-Host "[MSIX] Normalized 3-part version '$raw' to MSIX 4-part version '$fourPart'."
    } elseif ($raw -match '^(\d+)\.(\d+)\.(\d+)\.(\d+)$') {
        $fourPart = $raw
    } else {
        throw "Invalid MSIX version '$raw'. Expected Major.Minor.Build or Major.Minor.Build.Revision (numeric segments only)."
    }

    foreach ($part in $fourPart.Split('.')) {
        $num = [int]$part
        if ($num -lt 0 -or $num -gt 65535) {
            throw "Invalid MSIX version segment '$part' in '$fourPart'. Each segment must be between 0 and 65535."
        }
    }

    return $fourPart
}

function Test-StagedManifest {
    param(
        [string]$ManifestPath,
        [string]$StageDir,
        [string]$ExpectedVersion
    )

    $rawText = Get-Content -LiteralPath $ManifestPath -Raw -Encoding UTF8
    foreach ($stale in @("Markdown Viewer", "markdown-viewer", "com.markdownviewer")) {
        if ($rawText.IndexOf($stale, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
            throw "Manifest validation failed: found stale reference '$stale' in AppxManifest.xml."
        }
    }

    [xml]$doc = $rawText
    $ns = New-Object System.Xml.XmlNamespaceManager($doc.NameTable)
    $ns.AddNamespace("f", "http://schemas.microsoft.com/appx/manifest/foundation/windows10")
    $ns.AddNamespace("uap", "http://schemas.microsoft.com/appx/manifest/uap/windows10")
    $ns.AddNamespace("rescap", "http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities")
    $ns.AddNamespace("desktop", "http://schemas.microsoft.com/appx/manifest/desktop/windows10")

    $identity = $doc.SelectSingleNode("/f:Package/f:Identity", $ns)
    if ($null -eq $identity) { throw "Manifest validation failed: missing <Identity> element." }
    if ($identity.GetAttribute("Name") -ne $ExpectedIdentityName) {
        throw "Manifest validation failed: Identity/@Name is '$($identity.GetAttribute('Name'))', expected '$ExpectedIdentityName'."
    }
    if ($identity.GetAttribute("Publisher") -ne $ExpectedPublisher) {
        throw "Manifest validation failed: Identity/@Publisher is '$($identity.GetAttribute('Publisher'))', expected '$ExpectedPublisher'."
    }
    if ($identity.GetAttribute("ProcessorArchitecture") -ne $ExpectedArchitecture) {
        throw "Manifest validation failed: Identity/@ProcessorArchitecture is '$($identity.GetAttribute('ProcessorArchitecture'))', expected '$ExpectedArchitecture'."
    }
    if ($identity.GetAttribute("Version") -ne $ExpectedVersion) {
        throw "Manifest validation failed: Identity/@Version is '$($identity.GetAttribute('Version'))', expected '$ExpectedVersion'."
    }

    $pubDisplay = $doc.SelectSingleNode("/f:Package/f:Properties/f:PublisherDisplayName", $ns)
    if ($null -eq $pubDisplay -or $pubDisplay.InnerText -ne $ExpectedPublisherDisplayName) {
        throw "Manifest validation failed: PublisherDisplayName must be '$ExpectedPublisherDisplayName'."
    }

    $apps = $doc.SelectNodes("/f:Package/f:Applications/f:Application", $ns)
    if ($null -eq $apps -or $apps.Count -ne 1) {
        throw "Manifest validation failed: expected exactly 1 <Application> element."
    }
    $app = $apps[0]
    if ($app.GetAttribute("Id") -ne $ExpectedApplicationId) {
        throw "Manifest validation failed: Application/@Id is '$($app.GetAttribute('Id'))', expected '$ExpectedApplicationId'."
    }
    if ($app.GetAttribute("Executable") -ne $ExpectedExecutable) {
        throw "Manifest validation failed: Application/@Executable is '$($app.GetAttribute('Executable'))', expected '$ExpectedExecutable'."
    }

    $desktopExts = $doc.SelectNodes("//desktop:Extension[@Category='windows.fullTrustProcess']", $ns)
    foreach ($ext in $desktopExts) {
        if ($ext.GetAttribute("Executable") -ne $ExpectedExecutable) {
            throw "Manifest validation failed: desktop:Extension/@Executable is '$($ext.GetAttribute('Executable'))', expected '$ExpectedExecutable'."
        }
    }

    $fta = $doc.SelectNodes("//uap:Extension[@Category='windows.fileTypeAssociation']", $ns)
    if ($null -ne $fta -and $fta.Count -gt 0) {
        throw "Manifest validation failed: unexpected windows.fileTypeAssociation extension present."
    }

    $capsNode = $doc.SelectSingleNode("/f:Package/f:Capabilities", $ns)
    if ($null -eq $capsNode) {
        throw "Manifest validation failed: missing <Capabilities> element."
    }
    $capElements = @($capsNode.ChildNodes | Where-Object { $_.NodeType -eq [System.Xml.XmlNodeType]::Element })
    if ($capElements.Count -ne 1 -or $capElements[0].LocalName -ne "Capability" -or $capElements[0].NamespaceURI -ne "http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities" -or $capElements[0].GetAttribute("Name") -ne "runFullTrust") {
        throw "Manifest validation failed: Capabilities must contain only rescap:Capability Name='runFullTrust'."
    }

    $assetRefs = @()
    $logoNode = $doc.SelectSingleNode("/f:Package/f:Properties/f:Logo", $ns)
    if ($null -ne $logoNode) { $assetRefs += $logoNode.InnerText }

    $visual = $doc.SelectSingleNode("/f:Package/f:Applications/f:Application/uap:VisualElements", $ns)
    if ($null -ne $visual) {
        $assetRefs += $visual.GetAttribute("Square150x150Logo")
        $assetRefs += $visual.GetAttribute("Square44x44Logo")
    }
    $defaultTile = $doc.SelectSingleNode("//uap:DefaultTile", $ns)
    if ($null -ne $defaultTile) {
        $assetRefs += $defaultTile.GetAttribute("Wide310x150Logo")
    }
    $splash = $doc.SelectSingleNode("//uap:SplashScreen", $ns)
    if ($null -ne $splash) {
        $assetRefs += $splash.GetAttribute("Image")
    }

    foreach ($ref in ($assetRefs | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Select-Object -Unique)) {
        $relPath = $ref -replace '\\', [System.IO.Path]::DirectorySeparatorChar
        $fullPath = Join-Path $StageDir $relPath
        if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
            throw "Manifest validation failed: referenced asset not found in staging dir: $ref"
        }
    }

    $unusedAppIcon = Join-Path $StageDir "Assets\AppIcon.png"
    if (Test-Path -LiteralPath $unusedAppIcon) {
        throw "Manifest validation failed: unused Assets\AppIcon.png should not be staged."
    }

    Write-Host "[MSIX] Staged AppxManifest.xml validated successfully (Identity=$ExpectedIdentityName, Version=$ExpectedVersion, Arch=$ExpectedArchitecture, AppId=$ExpectedApplicationId)."
}

# 1. Resolve repository root reliably regardless of current working directory
$RepoRoot     = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..")).Path
$ConfigPath   = Join-Path $RepoRoot "build\config.yml"
$ExePath      = Join-Path $RepoRoot "bin\Lumark.exe"
$ManifestSrc  = Join-Path $RepoRoot "build\windows\msix\app_manifest.xml"
$AssetsSrcDir = Join-Path $RepoRoot "build\windows\msix\Assets"

if ([string]::IsNullOrWhiteSpace($OutputPath)) {
    $OutputPath = Join-Path $RepoRoot "bin\Lumark-x64.msix"
} elseif (-not [System.IO.Path]::IsPathRooted($OutputPath)) {
    $OutputPath = Join-Path $RepoRoot $OutputPath
}

Write-Host "[MSIX] Repository root: $RepoRoot"

# 2. Verify required inputs
if (-not (Test-Path -LiteralPath $ExePath -PathType Leaf)) {
    throw "Required executable not found: $ExePath. Run 'wails3 build' first."
}
if (-not (Test-Path -LiteralPath $ManifestSrc -PathType Leaf)) {
    throw "Required custom manifest not found: $ManifestSrc"
}
foreach ($asset in $RequiredAssets) {
    $assetPath = Join-Path $AssetsSrcDir $asset
    if (-not (Test-Path -LiteralPath $assetPath -PathType Leaf)) {
        throw "Required MSIX visual asset not found: $assetPath"
    }
}

# 3. Resolve version and locate MakeAppx.exe
$PackageVersion = Resolve-PackageVersion -ExplicitVersion $Version -ConfigPath $ConfigPath
$MakeAppxExe    = Resolve-MakeAppx
Write-Host "[MSIX] Using MakeAppx.exe: $MakeAppxExe"

# 4. Stage, stamp version on staged manifest, validate, and pack
$StageDir = Join-Path ([System.IO.Path]::GetTempPath()) ("lumark-msix-" + [guid]::NewGuid().ToString("N"))

try {
    $StageAssetsDir = Join-Path $StageDir "Assets"
    New-Item -ItemType Directory -Force -Path $StageAssetsDir | Out-Null

    $StageManifest = Join-Path $StageDir "AppxManifest.xml"
    Copy-Item -LiteralPath $ManifestSrc -Destination $StageManifest -Force
    Copy-Item -LiteralPath $ExePath -Destination (Join-Path $StageDir $ExpectedExecutable) -Force

    foreach ($asset in $RequiredAssets) {
        Copy-Item -LiteralPath (Join-Path $AssetsSrcDir $asset) -Destination (Join-Path $StageAssetsDir $asset) -Force
    }

    # Update Identity/@Version only on the staged copy (never modifies tracked source manifest)
    [xml]$manifestXml = Get-Content -LiteralPath $StageManifest -Raw -Encoding UTF8
    $nsMgr = New-Object System.Xml.XmlNamespaceManager($manifestXml.NameTable)
    $nsMgr.AddNamespace("f", "http://schemas.microsoft.com/appx/manifest/foundation/windows10")
    $identityNode = $manifestXml.SelectSingleNode("/f:Package/f:Identity", $nsMgr)
    if ($null -eq $identityNode) {
        throw "Missing <Identity> element in staged manifest: $StageManifest"
    }
    $identityNode.SetAttribute("Version", $PackageVersion)

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $writerSettings = New-Object System.Xml.XmlWriterSettings
    $writerSettings.Encoding = $utf8NoBom
    $writerSettings.Indent = $true
    $writer = [System.Xml.XmlWriter]::Create($StageManifest, $writerSettings)
    try {
        $manifestXml.Save($writer)
    } finally {
        $writer.Dispose()
    }

    # Validate staged manifest and assets before invoking MakeAppx
    Test-StagedManifest -ManifestPath $StageManifest -StageDir $StageDir -ExpectedVersion $PackageVersion

    $OutDir = Split-Path -Parent $OutputPath
    if (-not [string]::IsNullOrWhiteSpace($OutDir)) {
        New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
    }

    Write-Host "[MSIX] Packing unsigned MSIX package: $OutputPath"
    & $MakeAppxExe pack /o /d $StageDir /p $OutputPath
    if ($LASTEXITCODE -ne 0) {
        throw "MakeAppx.exe failed with exit code $LASTEXITCODE."
    }

    if (-not (Test-Path -LiteralPath $OutputPath -PathType Leaf)) {
        throw "Expected MSIX output was not created: $OutputPath"
    }
    $fileInfo = Get-Item -LiteralPath $OutputPath
    if ($fileInfo.Length -le 0) {
        throw "Generated MSIX output is empty (0 bytes): $OutputPath"
    }

    Write-Host "[MSIX] Success: $($fileInfo.FullName) ($($fileInfo.Length) bytes)"
}
finally {
    if (Test-Path -LiteralPath $StageDir) {
        Remove-Item -LiteralPath $StageDir -Recurse -Force -ErrorAction SilentlyContinue
        Write-Host "[MSIX] Cleaned up staging directory: $StageDir"
    }
}
