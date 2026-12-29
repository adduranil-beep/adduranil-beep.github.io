from osgeo import gdal
import numpy as np, math, json, concurrent.futures, pathlib
gdal.UseExceptions()
repo=pathlib.Path(__file__).resolve().parents[2]
rows=json.loads((repo/'flight/airports.js').read_text().split(' = ',1)[1].strip().rstrip(';'))
aps={r[0]:r for r in rows}
codes='CGK HLP DPS SUB BDO YIA JOG BPN UPG KNO BTH PKU PLM SRG LOP AMQ MDC DJJ BTJ TKG BKS BDJ SIN KUL BKK HND NRT LHR JFK LAX DXB SYD AMS HKG ICN TPE MNL'.split()
N=32; codesmap={10:'1',20:'2',30:'3',40:'4',50:'5',60:'6',70:'7',80:'8',90:'9',95:'a',100:'b',0:'0'}
def name(s,w):
 return ('N' if s>=0 else 'S')+f'{abs(s):02d}'+('E' if w>=0 else 'W')+f'{abs(w):03d}'
def load(code):
 if code not in aps: return code,None
 pathlib.Path("/tmp/skyways-worldcover-cache").mkdir(exist_ok=True); cache=pathlib.Path('/tmp/skyways-worldcover-cache')/(code+'.json')
 if cache.exists():return code,json.loads(cache.read_text())
 lat,lon=aps[code][4:6]; dy=.068;dx=dy/max(.2,math.cos(math.radians(lat)))
 s,n=lat-dy,lat+dy;w,e=lon-dx,lon+dx
 # 2x finer nearest overview, majority samples for each coarse grid cell
 m=N*2; lats=n-(np.arange(m)+.5)*(n-s)/m;lons=w+(np.arange(m)+.5)*(e-w)/m
 result=np.zeros((m,m),np.uint8)
 for ts in sorted(set((np.floor(lats/3)*3).astype(int))):
  for tw in sorted(set((np.floor(lons/3)*3).astype(int))):
   ys=np.where((lats>=ts)&(lats<ts+3))[0];xs=np.where((lons>=tw)&(lons<tw+3))[0]
   tile=name(ts,tw)
   uri='https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_'+tile+'_Map.tif'
   try:
    ds=gdal.Open('/vsicurl/'+uri);gt=ds.GetGeoTransform()
    # sample aligned windows, one source output per sample, bounded reads.
    a=max(0,int((lons[xs[0]]-(e-w)/m/2-gt[0])/gt[1]));b=min(ds.RasterXSize,math.ceil((lons[xs[-1]]+(e-w)/m/2-gt[0])/gt[1]))
    c=max(0,int((lats[ys[0]]+(n-s)/m/2-gt[3])/gt[5]));d=min(ds.RasterYSize,math.ceil((lats[ys[-1]]-(n-s)/m/2-gt[3])/gt[5]))
    data=ds.ReadAsArray(a,c,b-a,d-c,buf_xsize=len(xs),buf_ysize=len(ys),resample_alg=gdal.GRIORA_NearestNeighbour)
    result[np.ix_(ys,xs)]=data
   except Exception as ex: print(code,tile,str(ex)[:160],flush=True)
 if np.count_nonzero(result)<m*m*.93:return code,None
 data=''
 for j in range(N):
  for i in range(N):
   cell=result[2*j:2*j+2,2*i:2*i+2].ravel()
   val=int(np.bincount(cell).argmax()) if len(set(cell))<4 else int(cell[0])
   data+=codesmap.get(val,'0')
 out=[round(s,6),round(w,6),round(n,6),round(e,6),data];cache.write_text(json.dumps(out))
 print(code, sorted(set(data)),flush=True)
 return code,out
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
 results=dict(pool.map(load,codes))
results={k:v for k,v in results.items() if v}
(repo/'flight/landcover-data.js').write_text('/* ESA WorldCover 2021 v200, CC BY 4.0, derived ~470m grids. See README. */\nwindow.SKY_LANDCOVER='+json.dumps(results,separators=(',',':'))+';\n')
print('complete',len(results),flush=True)
