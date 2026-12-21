import json,sys,time,urllib.request,urllib.parse
N=33;la0,la1,lo0,lo1=3.8435,3.8595,11.5135,11.5275
pts=[(la0+(la1-la0)*i/(N-1),lo0+(lo1-lo0)*j/(N-1)) for i in range(N) for j in range(N)]
out=[]
for k in range(0,len(pts),100):
    q='|'.join(f'{a:.6f},{b:.6f}' for a,b in pts[k:k+100])
    for attempt in range(5):
        try:
            r=urllib.request.Request('https://api.opentopodata.org/v1/srtm30m',data=urllib.parse.urlencode({'locations':q}).encode(),headers={'User-Agent':'banana-land-prototype/0.1'})
            d=json.load(urllib.request.urlopen(r,timeout=60));out+= [x['elevation'] for x in d['results']];break
        except Exception as e:
            print('retry',k,e,file=sys.stderr);time.sleep(3*(attempt+1))
    time.sleep(1.2)
json.dump({'n':N,'bbox':[la0,la1,lo0,lo1],'h':out},open(sys.argv[1],'w'))
print(len(out),min(out),max(out))
