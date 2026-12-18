Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead('Zernflow-package.zip')
foreach ($e in $zip.Entries) {
    Write-Host $e.FullName
}
$zip.Dispose()