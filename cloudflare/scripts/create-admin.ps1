param(
  [Parameter(Mandatory = $true)]
  [string]$Email,
  [switch]$Local
)

$ErrorActionPreference = "Stop"
$workerDirectory = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\worker"))
$materialScript = Join-Path $PSScriptRoot "create-admin-material.mjs"
$materialOutput = & node $materialScript --email $Email
if ($LASTEXITCODE -ne 0) {
  throw "Could not prepare the administrator credential."
}
$material = $materialOutput | ConvertFrom-Json
$sqlFile = [System.IO.Path]::GetFullPath([string]$material.sqlFile)
$workerPrefix = $workerDirectory.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
if (-not $sqlFile.StartsWith($workerPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "The generated SQL file is outside the Worker directory."
}

Push-Location $workerDirectory
try {
  $target = if ($Local) { "--local" } else { "--remote" }
  & npx wrangler d1 execute toronto-portfolio $target --file $sqlFile
  if ($LASTEXITCODE -ne 0) {
    throw "Cloudflare did not create the administrator credential."
  }
  Write-Output "Administrator credential created for $($material.email). Save this password now: $($material.password)"
}
finally {
  Pop-Location
  if (Test-Path -LiteralPath $sqlFile -PathType Leaf) {
    Remove-Item -LiteralPath $sqlFile -Force
  }
}
