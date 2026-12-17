# Export a Decentraland wearable GLB through Blender 4.5 LTS. Blender 5.x also works (pass -Blender):
# its bone order is patched back to the 4.5 order; see export_wearable.py and scripts/patch_glb_joint_order.py.
# Save the .blend in Blender 5.3 first; this reads the saved file and never writes it.
#
#   .\blender\export_wearable.ps1                                  # alien head test defaults
#   .\blender\export_wearable.ps1 -Mesh headModel -Out wearables\alien_head.glb -Category helmet
param(
    [string]$Mesh = "headModel",
    [string]$Out = "wearables\alien_head_test.glb",
    [string]$Category = "helmet",
    [string]$Blend = "blender\wearables5.blend",
    [string]$Blender = "C:\Users\New User\DCLProjects\blender-4.5.18-windows-x64\blender.exe"
)
$root = Split-Path $PSScriptRoot -Parent
Push-Location $root
try {
    if (-not (Test-Path $Blender)) { throw "Blender 4.5 not found at $Blender" }
    $output = & $Blender -b $Blend --python "blender\export_wearable.py" -- $Mesh $Out $Category 2>$null
    $output | Where-Object { $_ -match "^(prep:|note:|patch:|EXPORT|  Blender)" } | ForEach-Object { Write-Output $_ }
    if (-not ($output -match "^EXPORT OK")) { exit 1 }
} finally { Pop-Location }
