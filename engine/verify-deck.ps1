param(
    [Parameter(Mandatory)][string]$VideoPath,
    [Parameter(Mandatory)][string]$OutDir
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $OutDir | Out-Null

Write-Host "=== 1. ffprobe metadata ==="
$probeJson = ffprobe -v error -show_entries format=duration,size,bit_rate:stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels -of json $VideoPath
$probeJson | Write-Host
$meta = $probeJson | ConvertFrom-Json
$dur = [double]$meta.format.duration

Write-Host "=== 2. Full decode check ==="
ffmpeg -v error -i $VideoPath -f null -
if ($LASTEXITCODE -ne 0) { throw "Full decode check failed!" }
Write-Host "Full decode OK"

Write-Host "=== 3. Black frame check ==="
$ErrorActionPreference = 'Continue'
$blackOut = cmd /c "ffmpeg -v info -i `"$VideoPath`" -vf `"blackdetect=d=0.10:pix_th=0.05`" -f null - 2>&1"
$blackHits = $blackOut | Select-String "blackdetect"
if ($blackHits) { $blackHits } else { Write-Host "No black flashes detected" }

Write-Host "=== 4. Audio volume check ==="
$audioOut = Join-Path $OutDir "qc_mixed_audio.wav"
ffmpeg -v error -y -i $VideoPath -vn -acodec pcm_s16le -ar 44100 $audioOut
$volOut = cmd /c "ffmpeg -v info -i `"$audioOut`" -af `"volumedetect`" -f null - 2>&1"
$volOut | Select-String "mean_volume|max_volume"
$ErrorActionPreference = 'Stop'

Write-Host "=== 5. Extract 12 dynamic keyframes ==="
$inputs = @()
for ($i = 0; $i -lt 12; $i++) {
    $t = [Math]::Round(0.4 + ($dur - 0.8) * ($i / 11.0), 2)
    $framePath = Join-Path $OutDir ("qc_{0:D2}.jpg" -f $i)
    ffmpeg -v error -y -ss $t -i $VideoPath -frames:v 1 -q:v 2 $framePath
    $inputs += "-i"
    $inputs += $framePath
}
$scaleChain = (0..11 | ForEach-Object { "[$($_):v]scale=360:640[v$_]" }) -join ";"
$stackInputs = (0..11 | ForEach-Object { "[v$_]" }) -join ""
$sheet = Join-Path $OutDir "qc_contact_sheet.jpg"
ffmpeg -v error -y @inputs -filter_complex "$scaleChain;${stackInputs}xstack=inputs=12:layout=0_0|360_0|720_0|1080_0|0_640|360_640|720_640|1080_640|0_1280|360_1280|720_1280|1080_1280" $sheet
Write-Host "Saved contact sheet: $sheet"
