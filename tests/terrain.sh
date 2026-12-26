#!/bin/bash
# Optional. Use an empty directory with GDAL 3.10.3, curl and Node.
set -eu
test ! -e helens.json
for f in usgs.tif helens.xyz helens.tif; do test ! -e "$f"; done
curl -fsSL https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1/TIFF/current/n47w123/USGS_1_n47w123.tif -o usgs.tif
echo 'ccae8dc53130bc0aaca2dddf0975e234fbd7264cdcc4dea279d2aa47d730eca6  usgs.tif' | sha256sum -c -
gdalwarp -q -t_srs EPSG:26910 -te 555000 5113000 567000 5125800 -tr 40 40 -r bilinear -et 0 -ovr NONE -of GTiff usgs.tif helens.tif
gdal_translate -q -of XYZ helens.tif helens.xyz
node --input-type=module <<'JS'
import fs from 'node:fs'
const z=fs.readFileSync('helens.xyz','utf8').trim().split('\n').map(s=>Math.round(Number(s.trim().split(/\s+/)[2])*10)/10)
if(z.length!==96000||!z.every(h=>h>0&&h<2600))throw Error('Unexpected terrain')
fs.writeFileSync('helens.json',JSON.stringify({width:300,height:320,dx:40,dy:40,z})+'\n')
JS
