# MotoQuest: zbuduj i wgraj na telefon jednym poleceniem.
#
# Uzycie:  npm run android:deploy
#      albo powershell -ExecutionPolicy Bypass -File scripts\deploy-phone.ps1 [-SkipBuild] [-NoLaunch] [-Serial <id>]
#
# - buduje APK (scripts\build-android.ps1, podpisany wlasnym kluczem jesli istnieje),
# - znajduje telefon przez ADB (USB lub Wi-Fi), domyslnie OnePlus 8 (b89d43d2),
# - instaluje z zachowaniem danych (adb install -r),
# - uruchamia MotoQuest tylko, gdy na ekranie nie ma innej aplikacji
#   (np. BMW OS) - wtedy nie przerywa i tylko informuje.

param(
  [switch]$SkipBuild,
  [switch]$NoLaunch,
  [string]$Serial = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"
$package = "pl.motoquest.app"
$preferred = "b89d43d2"

if (-not (Test-Path $adb)) { throw "Nie znaleziono adb: $adb" }

if (-not $SkipBuild) {
  & powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "build-android.ps1")
  if ($LASTEXITCODE -ne 0) { throw "Budowanie nie powiodlo sie." }
}

$apk = Join-Path $root "release\MotoQuest.apk"
if (-not (Test-Path $apk)) { $apk = Join-Path $root "release\MotoQuest-debug.apk" }
if (-not (Test-Path $apk)) { throw "Brak APK w folderze release." }

# Wybor telefonu: podany serial > OnePlus 8 > jedyne podlaczone urzadzenie.
$devices = & $adb devices | Select-Object -Skip 1 | Where-Object { $_ -match "\tdevice$" } | ForEach-Object { ($_ -split "\t")[0] }
if (-not $Serial) {
  $Serial = $devices | Where-Object { $_ -like "*$preferred*" } | Select-Object -First 1
}
if (-not $Serial -and @($devices).Count -eq 1) { $Serial = @($devices)[0] }
if (-not $Serial) {
  throw "Nie widze telefonu. Podlacz USB albo wlacz debugowanie bezprzewodowe (urzadzenia: $($devices -join ', '))."
}

Write-Host "== Telefon: $Serial"
Write-Host "== Instalacja: $apk"
& $adb -s $Serial install -r $apk
if ($LASTEXITCODE -ne 0) {
  throw "Instalacja nieudana. Jesli to blad podpisu, APK jest podpisany innym kluczem niz wersja na telefonie."
}

$version = (& $adb -s $Serial shell dumpsys package $package | Select-String "versionName=" | Select-Object -First 1).ToString().Trim()
Write-Host "== Zainstalowano: $version"

if ($NoLaunch) { return }

$top = (& $adb -s $Serial shell dumpsys activity activities | Select-String "topResumedActivity" | Select-Object -First 1)
$topText = if ($top) { $top.ToString() } else { "" }
$awake = (& $adb -s $Serial shell dumpsys power | Select-String "mWakefulness=Awake") -ne $null

if (-not $awake) {
  Write-Host "== Ekran wylaczony - nie uruchamiam. Otworz MotoQuest recznie."
} elseif ($topText -and ($topText -notmatch $package) -and ($topText -notmatch "launcher|PhoneHomeActivity|home")) {
  Write-Host "== Na ekranie jest inna aplikacja - nie przerywam jej. Otworz MotoQuest recznie."
  Write-Host "   $($topText.Trim())"
} else {
  & $adb -s $Serial shell am start -n "$package/.MainActivity" | Out-Null
  Write-Host "== Uruchomiono MotoQuest."
}
