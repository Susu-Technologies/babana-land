"""Estimate height per OSM footprint from Google Open Buildings Temporal 2023.
Run with the two .tif paths as arguments. See README for sources and limitations.
"""
import json, math, sys
from pathlib import Path
import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.warp import transform
from rasterio.windows import Window
from rasterio.transform import from_origin

root = Path(__file__).resolve().parents[1]
raw = (root / 'mvog-data.js').read_text(encoding='utf-8')
buildings = json.loads(raw[raw.index('{'):raw.rindex('}')+1])['bld']
# UTM 32N, read only the 2 km strip spanning the seam between two scenes.
west, north = 778900, 427600
origin = from_origin(west,north,.5,.5)
matrix = np.zeros((2,5200,4400), dtype='float32')
for path in sys.argv[1:]:
    with rasterio.open(path) as src:
        assert src.crs.to_epsg()==32632 and src.descriptions[1:]==('building_height','building_presence')
        row,col=src.index(west,north)
        first,last=max(0,-row),min(matrix.shape[1],src.height-row)
        matrix[:,first:last,:]=src.read([2,3],window=Window(col,row+first,4400,last-first))
lon_scale=111320*math.cos(math.radians(3.8515))
def estimate(item):
    levels,f,kind=item
    if levels: return 0
    x,y=transform(4326,32632,[11.5205+v/lon_scale for v in f[0::2]],[3.8515-v/110574 for v in f[1::2]])
    a=max(0,int(2*(min(x)-west)))
    b=min(matrix.shape[2],math.ceil(2*(max(x)-west)))
    c=max(0,int(2*(north-max(y))))
    d=min(matrix.shape[1],math.ceil(2*(north-min(y))))
    if a>=b or c>=d: return 0
    polygon={'type':'Polygon','coordinates':[list(zip(x,y))]}
    inside=geometry_mask([polygon],out_shape=(d-c,b-a),transform=origin*origin.translation(a,c),invert=True)
    height,presence=matrix[:,c:d,a:b]
    valid=inside & (presence>=.4) & (height>=2)
    if valid.sum()<max(8,inside.sum()*.12): return 0
    return float(np.median(height[valid]))
result=[estimate(b) for b in buildings]
print('estimates',np.count_nonzero(result),'percentiles',np.percentile(result,[0,25,50,75,90,99,100]))
(root/'heights.js').write_text('// Google Research Open Buildings 2.5D Temporal 2023, ODbL. Aligned to MVOG.bld.\nwindow.HEIGHTS='+json.dumps(result,separators=(',',':'))+';\n',encoding='utf-8')
