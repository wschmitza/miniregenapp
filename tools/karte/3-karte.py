# Baut karte.json: Koordinaten als ganze Tausendstelgrad, Linien differenzkodiert.
import json,math
from shapely.geometry import shape,box,LineString,MultiLineString,Polygon,Point
from shapely.ops import unary_union
from shapely.strtree import STRtree
B=box(1.5,45.6,18.6,56.3)
L=lambda f:json.load(open(f+'.json'))['features']
def enc(c):
    out=[];px=py=0
    for x,y in c:
        X,Y=round(x*1000),round(y*1000)
        if out and X==px and Y==py: continue
        out+=[X-px,Y-py];px,py=X,Y
    return out
def lines(g):
    if g.is_empty: return []
    if g.geom_type=='LineString': return [g]
    return [l for x in getattr(g,'geoms',[]) for l in lines(x)]
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g]
    return [l for x in getattr(g,'geoms',[]) for l in polys(x)]
S=lambda g,t=.004:g.simplify(t)
out={}
land=unary_union([shape(f['geometry']).buffer(0).intersection(B) for f in L('ne_10m_land')])
out['land']=[enc(r.coords) for p in polys(land) if p.area>.0008 for r in [S(p,.003).exterior]]
riv=[]
def smooth(p):
    q=[p[0]]
    for i in range(1,len(p)-1): q.append(tuple((p[i-1][k]+2*p[i][k]+p[i+1][k])/4 for k in(0,1)))
    return q+[p[-1]]
own=[]
for n,w,p in json.load(open('rivers-de.json')):
    l=S(LineString(smooth(smooth([tuple(c) for c in p]))),.003)
    own.append(l); riv.append([w]+enc(l.coords))
cover=unary_union([l.buffer(.075) for l in own])
seen=0
for f in L('ne_10m_rivers_lake_centerlines')+L('ne_10m_rivers_europe'):
    if not f['geometry']: continue
    g=shape(f['geometry']).intersection(B).difference(cover)
    for l in lines(g):
        if l.length<.25: continue
        r=f['properties']['scalerank']; seen+=1
        riv.append([1 if r<=5 else 2 if r<=9 else 3]+enc(S(l).coords))
out['rivers']=riv
lk=[shape(f['geometry']).buffer(0) for f in L('ne_10m_lakes')+L('ne_10m_lakes_europe') if f['geometry']]
lk=unary_union([g for g in lk if g.intersects(B)])
out['lakes']=[enc(S(p,.002).exterior.coords) for p in polys(lk) if p.area>.0006]
bl=[shape(f['geometry']).intersection(B) for f in L('ne_10m_admin_0_boundary_lines_land')]
from shapely.ops import linemerge
merge=lambda gs: lines(linemerge([l for g in gs for l in lines(g)]))
out["borders"]=[enc(S(l).coords) for l in merge(bl)]
st=[shape(f['geometry']) for f in L('ne_10m_admin_1_states_provinces_lines') if (f['properties'].get('ADM0_A3') or f['properties'].get('adm0_a3'))=='DEU']
out["states"]=[enc(S(l).coords) for l in merge(st)]
de={'Munich':'München','Vienna':'Wien','Prague':'Prag','Copenhagen':'Kopenhagen','Brussels':'Brüssel','The Hague':'Den Haag','Wrocław':'Breslau','Poznań':'Posen','Szczecin':'Stettin','Brno':'Brünn','Strasbourg':'Straßburg','Antwerpen':'Antwerpen','Pilsen':'Pilsen','Genève':'Genf','Liège':'Lüttich','Nijmegen':'Nimwegen','Bolzano':'Bozen','Luxembourg':'Luxemburg','Mulhouse':'Mülhausen','Århus':'Aarhus','Halle (Saale)':'Halle','Frankfurt am Main':'Frankfurt','Ljubljana':'Laibach','Klagenfurt am Wörthersee':'Klagenfurt','Hanau am Main':'Hanau','Marburg an der Lahn':'Marburg','Offenbach':'Offenbach'}
T=[];acc={}
for n,x,y,p,cc,f in sorted(json.load(open('cities.json')),key=lambda c:-c[3]):
    if f in('PPLX','PPLS','PPLL') or p<(8000 if cc=='DE' else 35000): continue
    if cc!='DE' and any(math.hypot((x-a)*.63,y-b)<.12 for a,b in acc.get(cc,[])) : continue   # Vororte
    acc.setdefault(cc,[]).append((x,y))
    n=de.get(n,n)
    if n=='Bochum-Hordel': continue
    T.append([n,round(x*1000),round(y*1000),round(p/1000)])
out['towns']=T
s=json.dumps(out,ensure_ascii=False,separators=(',',':'))
open('karte.json','w').write(s)
print({k:len(v) for k,v in out.items()},len(s),'NE-Flüsse',seen,[t[0] for t in T if any(ord(c)>0x17f for c in t[0])])
print([t[0] for t in T][:60])
