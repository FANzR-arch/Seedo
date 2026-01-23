Add-Type -AssemblyName System.Drawing
$sourcePath = "d:\00_Formula\03_Coding\20260110_Seedo_v2\apps\desktop\src-tauri\icons\icon.png"
$destPath = "d:\00_Formula\03_Coding\20260110_Seedo_v2\apps\desktop\src-tauri\icons\icon.ico"

if (Test-Path $sourcePath) {
    try {
        $img = [System.Drawing.Bitmap]::FromFile($sourcePath)
        # Create a new icon from the bitmap handle
        # Note: GetHicon creates a cursor handle which is valid for icon saving but 
        # for high quality standard icons usually requires multi-size framing.
        # However, for a quick fix this often works for the main display.
        
        $handle = $img.GetHicon()
        $icon = [System.Drawing.Icon]::FromHandle($handle)
        
        $fs = [System.IO.FileStream]::new($destPath, [System.IO.FileMode]::Create)
        $icon.Save($fs)
        $fs.Close()
        
        # Cleanup
        [System.Runtime.InteropServices.Marshal]::DestroyIcon($handle) | Out-Null
        $img.Dispose()
        $icon.Dispose()
        
        Write-Host "Success: Converted to icon.ico"
    } catch {
        Write-Error "Failed to convert: $_"
        exit 1
    }
} else {
    Write-Error "Source file not found"
    exit 1
}
