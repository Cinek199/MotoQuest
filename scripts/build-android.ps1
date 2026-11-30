# MotoQuest 2.0 offline - pelny build APK.
# Projekt lezy na F: (exFAT), na ktorym Node/webpack nie dziala (EISDIR przy readlink),
# dlatego budujemy w lustrze na dysku NTFS i kopiujemy gotowe APK z powrotem.
#
# Uzycie:  powershell -ExecutionPolicy Bypass -File scripts\build-android.ps1

$ErrorActionPreference = "Stop"

$src = Split-Path -Parent $PSScriptRoot
$mirror = if ($env:MQ_BUILD_DIR) { $env:MQ_BUILD_DIR } else { "D:\MotoQuest-build" }
$sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"

Write-Host "== Lustro: $src -> $mirror"
robocopy $src $mirror /MIR /NFL /NDL /NJH /NJS /NP `
  /XD node_modules .next out .git release `
      "$src\android\app\build" "$src\android\build" "$src\android\.gradle" "$src\android\app\src\main\assets\public" `
  /XF local.properties dev-3010.log | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy failed ($LASTEXITCODE)" }

Set-Content -Path "$mirror\android\local.properties" -Value ("sdk.dir=" + ($sdk -replace '\\', '\\')) -Encoding ascii

Push-Location $mirror
try {
  $lockHash = (Get-FileHash package-lock.json).Hash
  $stamp = "node_modules\.mq-lock-hash"
  if (-not (Test-Path $stamp) -or (Get-Content $stamp) -ne $lockHash) {
    Write-Host "== npm ci"
    npm ci --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }
    Set-Content $stamp $lockHash
  }

  Write-Host "== next build (static export)"
  npx next build
  if ($LASTEXITCODE -ne 0) { throw "next build failed" }
  node scripts/prepare-android-web.cjs
  if ($LASTEXITCODE -ne 0) { throw "prepare-android-web failed" }

  Write-Host "== cap sync android"
  npx cap sync android
  if ($LASTEXITCODE -ne 0) { throw "cap sync failed" }
  # Pliki generowane przez cap sync (lista pluginow) wracaja do repo.
  foreach ($f in @("android/capacitor.settings.gradle", "android/app/capacitor.build.gradle")) {
    Copy-Item "$mirror\$f" "$src\$f" -Force
  }

  $keyProps = if ($env:MQ_KEYSTORE_PROPERTIES) { $env:MQ_KEYSTORE_PROPERTIES } else { Join-Path $env:USERPROFILE "MotoQuest-klucz\keystore.properties" }
  $release = Test-Path $keyProps
  $task = if ($release) { "assembleRelease" } else { "assembleDebug" }
  Write-Host "== gradle $task"
  Push-Location android
  .\gradlew.bat $task --console=plain
  if ($LASTEXITCODE -ne 0) { throw "gradle failed" }
  Pop-Location

  $apk = if ($release) { "$mirror/android/app/build/outputs/apk/release/app-release.apk" } else { "$mirror/android/app/build/outputs/apk/debug/app-debug.apk" }
  $name = if ($release) { "MotoQuest.apk" } else { "MotoQuest-debug.apk" }
  New-Item -ItemType Directory -Force "$src/release" | Out-Null
  Copy-Item $apk "$src/release/$name" -Force
  Write-Host "== GOTOWE: $src/release/$name"
}
finally {
  Pop-Location
}
