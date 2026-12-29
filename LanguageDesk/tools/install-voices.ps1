# Installs Windows' own voices for the desks in this copy, which work offline (the desk falls back to them when the
# online voices fail). Started from the LanguageDesk tray menu with -Langs zh-CN,nb-NO,de-DE; needs administrator
# rights and Windows Update.
param([string]$Langs = 'zh-CN,nb-NO')
$codes = $Langs -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ }
$caps = foreach ($l in $codes) { "Language.Basic~~~$l~0.0.1.0"; "Language.TextToSpeech~~~$l~0.0.1.0" }
$failed = $false
Write-Host "Installing the voices ($($codes -join ', ')). This downloads from Windows Update and can take a few minutes.`n"
foreach ($c in $caps) {
    $state = (Get-WindowsCapability -Online -Name $c).State
    if ($state -eq 'Installed') { Write-Host "  already there: $c"; continue }
    Write-Host "  installing:    $c"
    try { Add-WindowsCapability -Online -Name $c -ErrorAction Stop | Out-Null }
    catch { Write-Host "  failed:        $($_.Exception.Message)" -ForegroundColor Red; $failed = $true }
}
if ($failed) {
    Write-Host "`nSomething didn't install. Check the internet connection and try again from the tray menu."
    Read-Host "Press Enter to close"
    exit 1
}
Write-Host "`nDone."
Start-Sleep 2
