$ErrorActionPreference = "Stop"
if (!$env:COHIVRA_SIGNING_PROPERTIES -or !$env:COHIVRA_VERSION_CODE -or
    ($env:COHIVRA_UPLOAD_SHA256 -replace ':','') -notmatch '^[a-fA-F0-9]{64}$') {
    throw "Configure the upload credentials, certificate fingerprint and version code in docs/DEPLOYMENT.md first."
}
$env:NODE_ENV = 'production'
Push-Location (Join-Path $PSScriptRoot '../android')
try {
    $arguments = @(':app:bundleRelease','-I', (Join-Path $PSScriptRoot 'sign-release.gradle'))
    if ($env:COHIVRA_ANDROID_PATHS) { $arguments += @('-I', $env:COHIVRA_ANDROID_PATHS) }
    & .\gradlew.bat @arguments
    if ($LASTEXITCODE -ne 0) { throw 'Android release build failed.' }
    & java (Join-Path $PSScriptRoot 'VerifyBundle.java') 'app/build/outputs/bundle/release/app-release.aab'
    if ($LASTEXITCODE -ne 0) { throw 'Do not upload this bundle.' }
} finally {
    Pop-Location
}
