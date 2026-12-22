# Reuse the private direct-distribution identity. This script never generates a replacement.
param(
  [Parameter(Mandatory=$true)][ValidateRange(2,2100000000)][int]$VersionCode,
  [switch]$VerifyOnly
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$private = Join-Path $env:LOCALAPPDATA 'Cohivra/Signing/Direct'
$env:COHIVRA_SIGNING_PROPERTIES = Join-Path $private 'key.properties'
$cert = Join-Path $private 'direct.der'
if (!(Test-Path -LiteralPath $cert) -or !(Test-Path -LiteralPath $env:COHIVRA_SIGNING_PROPERTIES)) {
  throw 'Restore the existing Cohivra Direct signing folder before building an update.'
}
$env:COHIVRA_VERSION_CODE = "$VersionCode"
if (!$env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
$tools = Get-ChildItem -Path "$env:ANDROID_HOME/build-tools/*/apksigner.bat" |
  Sort-Object FullName -Descending | Select-Object -First 1
if (!$tools) { throw 'Android SDK build tools are missing.' }
$bin = $tools.DirectoryName
$android = Join-Path $PSScriptRoot '../android'
$apk = Join-Path $android 'app/build/outputs/apk/release/app-release.apk'
if (!$VerifyOnly) {
  $env:NODE_ENV = 'production'
  $env:EXPO_NO_DOTENV = '1'
  Get-Content -LiteralPath "$PSScriptRoot/../.env.local" | ForEach-Object {
    if ($_ -match '^(EXPO_PUBLIC_(SUPABASE_URL|SUPABASE_PUBLISHABLE_KEY|COHIVRA_CLOUD))=(.+)$') {
      [Environment]::SetEnvironmentVariable($Matches[1], $Matches[3].Trim().Trim('"').Trim("'"), 'Process')
    }
  }
  if ($env:EXPO_PUBLIC_COHIVRA_CLOUD -ne '1' -or $env:EXPO_PUBLIC_SUPABASE_URL -notmatch '^https://[a-z0-9]+\.supabase\.co$' -or
      $env:EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY -notlike 'sb_publishable_*') { throw 'Check mobile cloud configuration.' }
  $env:EXPO_PUBLIC_PASSWORD_LOGIN = '0'
  $arguments = @(':app:assembleRelease', '--max-workers=3', '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a', '-I', "$PSScriptRoot/sign-release.gradle")
  if ($env:COHIVRA_ANDROID_PATHS) { $arguments += @('-I', $env:COHIVRA_ANDROID_PATHS) }
  Push-Location $android
  try {
    & .\gradlew.bat @arguments
    if ($LASTEXITCODE) { throw 'Android release build failed.' }
  } finally { Pop-Location }
}
$signature = & $tools.FullName verify --verbose --print-certs $apk
if ($LASTEXITCODE) { throw 'Invalid APK signature.' }
$expected = (Get-FileHash -LiteralPath $cert -Algorithm SHA256).Hash
$digests = @($signature | ForEach-Object {
  if ($_ -match '^(?:Signer #1|V[0-9.]+ Signer:) certificate SHA-256 digest: ([0-9a-f]{64})$') { $Matches[1] }
} | Sort-Object -Unique)
if ($digests.Count -ne 1 -or $digests[0] -ne $expected -or
    !($signature -match '^Number of signers: 1$')) { throw 'The APK has a different signer.' }
& "$bin/zipalign.exe" -c -P 16 4 $apk
if ($LASTEXITCODE) { throw 'APK alignment check failed.' }
$manifest = & "$bin/aapt.exe" dump badging $apk
if ($LASTEXITCODE -or !($manifest -match "^package: name='com\.regine032104\.cohivra' versionCode='$VersionCode'") -or
    ($manifest -match 'application-debuggable') -or !($manifest -match "native-code:.*'arm64-v8a'") -or
    !($manifest -match "native-code:.*'armeabi-v7a'")) { throw 'Check package, version, release mode and ARM support.' }
$output = Join-Path $root 'dist/android'
New-Item -Path $output -ItemType Directory -Force | Out-Null
$file = Join-Path $output "Cohivra-Android-$VersionCode.apk"
Copy-Item -LiteralPath $apk -Destination $file
$hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
"$hash  $(Split-Path $file -Leaf)" | Set-Content -Encoding ascii -LiteralPath "$file.sha256"
Write-Output "Verified direct APK $file"
