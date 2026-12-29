import json,heapq,math
from scipy.spatial import cKDTree
KX=math.cos(math.radians(51))
P=set()
for p in json.load(open('water-de.json')):
    r=p[0]
    if len(r)>5000: continue
    if len(r)>12:
        for c in r: P.add((round(c[0],4),round(c[1],4)))
    P.add((round(sum(c[0] for c in r)/len(r),4),round(sum(c[1] for c in r)/len(r),4)))
P=list(P); Q=[(x*KX*111.3,y*111.3) for x,y in P]; T=cKDTree(Q)
C={}
for n,x,y,pop,cc,f in json.load(open('cities.json')):
    if n not in C or (cc=='DE',pop)>(C[n][3]=='DE',C[n][2]): C[n]=(x,y,pop,cc)
def find(n):
    if isinstance(n,tuple): return n
    if n in C: return C[n][:2]
    c=[k for k in C if k.startswith(n) and C[k][3]=='DE']
    if not c: raise Exception('? '+n)
    return C[max(c,key=lambda k:C[k][2])][:2]
R=[ # Name, Breitenklasse 1 groß … 3 klein, Wegpunkte flussabwärts
('Rhein',1,[(9.49,47.50),(8.86,47.66),'Schaffhausen','Waldshut-Tiengen','Rheinfelden','Weil am Rhein','Breisach','Kehl','Speyer','Worms','Mainz',(7.90,49.97),'Koblenz','Bonn','Köln','Düsseldorf','Duisburg','Wesel','Emmerich',(6.1,51.86)]),
('Neckar',2,['Rottweil','Horb','Tübingen','Plochingen',(9.22,48.80),'Heilbronn','Eberbach','Heidelberg','Mannheim']),
('Main',2,['Lichtenfels','Bamberg','Haßfurt','Schweinfurt','Kitzingen','Ochsenfurt','Würzburg','Karlstadt','Gemünden','Lohr','Wertheim','Miltenberg','Aschaffenburg','Hanau','Frankfurt am Main',(8.29,49.995)]),
('Regnitz',3,['Fürth','Erlangen','Forchheim','Bamberg']),
('Mosel',2,['Remich','Trier','Bernkastel-Kues','Traben-Trarbach','Zell','Cochem','Koblenz']),
('Saar',3,['Saarbrücken','Saarlouis','Merzig','Saarburg','Konz']),
('Nahe',3,['Idar-Oberstein','Kirn','Bad Kreuznach',(7.90,49.97)]),
('Lahn',3,['Biedenkopf','Marburg','Gießen','Wetzlar','Weilburg','Limburg','Nassau','Lahnstein']),
('Sieg',3,[(8.02,50.87),(7.88,50.81),(7.73,50.78),(7.62,50.76),(7.45,50.77),(7.28,50.775),(7.2,50.79),(7.02,50.77)]),
('Ruhr',3,['Meschede','Arnsberg','Schwerte','Hattingen','Mülheim','Duisburg']),
('Lippe',3,['Lippstadt','Hamm','Lünen','Haltern','Dorsten','Wesel']),
('Ems',2,['Warendorf','Greven','Rheine','Lingen','Meppen','Papenburg','Leer','Emden']),
('Hase',3,['Osnabrück','Bramsche','Quakenbrück','Haselünne','Meppen']),
('Hunte',3,['Diepholz','Wildeshausen','Oldenburg','Elsfleth']),
('Weser',1,['Hannoversch Münden','Bad Karlshafen','Höxter','Holzminden','Bodenwerder','Hameln','Rinteln','Vlotho','Minden','Nienburg','Hoya','Achim','Bremen','Vegesack','Brake','Nordenham',(8.56,53.56)]),
('Werra',3,['Meiningen','Bad Salzungen','Eschwege','Witzenhausen','Hannoversch Münden']),
('Fulda',3,['Fulda','Bad Hersfeld','Rotenburg an der Fulda','Melsungen','Kassel','Hannoversch Münden']),
('Eder',3,[(8.95,51.18),'Fritzlar',(9.48,51.21)]),
('Aller',2,['Wolfsburg','Gifhorn','Celle','Schwarmstedt','Verden',(9.186,52.945)]),
('Elbe',1,['Pardubice',(14.47,50.35),'Litoměřice','Ústí nad Labem',(14.21,50.78),(13.94,50.965),(13.74,51.055),(13.47,51.165),(13.30,51.31),(13.01,51.56),(12.65,51.86),'Dessau','Schönebeck','Magdeburg','Tangermünde','Wittenberge','Dömitz','Lauenburg','Geesthacht','Hamburg','Wedel','Glückstadt',(9.05,53.88)]),
('Saale',2,['Saalfeld','Rudolstadt','Jena','Naumburg','Weißenfels','Merseburg','Halle (Saale)','Bernburg','Calbe',(11.90,51.955)]),
('Unstrut',3,['Sömmerda','Artern','Freyburg','Naumburg']),
('Weiße Elster',3,['Plauen','Greiz','Gera','Zeitz','Leipzig','Halle (Saale)']),
('Mulde',3,['Zwickau','Glauchau','Rochlitz','Grimma','Wurzen','Eilenburg','Bitterfeld-Wolfen','Dessau']),
('Schwarze Elster',3,['Senftenberg','Elsterwerda','Bad Liebenwerda','Herzberg','Jessen',(12.82,51.81)]),
('Havel',2,['Zehdenick','Oranienburg','Spandau','Potsdam','Werder','Brandenburg an der Havel','Rathenow','Havelberg',(11.88,52.90)]),
('Spree',3,['Bautzen',(14.38,51.57),'Cottbus','Lübben','Beeskow','Fürstenwalde','Köpenick','Spandau']),
('Oder',1,['Wrocław','Brzeg Dolny','Głogów','Nowa Sól','Krosno Odrzańskie','Eisenhüttenstadt','Frankfurt (Oder)','Schwedt','Szczecin']),
('Neiße',3,['Zittau','Görlitz','Bad Muskau','Forst','Guben',(14.74,52.07)]),
('Peene',3,['Malchin','Demmin','Anklam',(13.8,53.85)]),
('Eider',3,['Rendsburg','Friedrichstadt','Tönning']),
('Trave',3,['Bad Segeberg','Bad Oldesloe','Lübeck','Travemünde']),
('Nord-Ostsee-Kanal',3,['Brunsbüttel','Rendsburg','Kiel']),
('Mittellandkanal',3,['Hörstel','Bramsche','Lübbecke','Minden','Garbsen','Sehnde','Peine','Wolfsburg','Haldensleben','Magdeburg']),
('Elbe-Seitenkanal',3,[(10.62,52.45),'Uelzen','Bad Bevensen',(10.50,53.37)]),
('Donau',1,['Donaueschingen','Tuttlingen','Sigmaringen',(9.72,48.28),(9.99,48.395),(10.49,48.575),'Donauwörth','Ingolstadt','Kelheim','Regensburg','Straubing','Deggendorf','Vilshofen','Passau','Linz',(15.6,48.40),'Vienna']),
('Iller',3,['Sonthofen','Kempten','Memmingen','Illertissen','Ulm']),
('Lech',2,['Reutte','Füssen','Schongau','Landsberg','Augsburg','Rain']),
('Isar',2,['Bad Tölz','Wolfratshausen','München','Freising','Landshut','Dingolfing','Landau an der Isar','Plattling']),
('Inn',1,['Landeck','Innsbruck',(12.166,47.583),(12.135,47.855),(12.23,48.06),(12.52,48.24),(13.02,48.26),(13.43,48.455),'Passau']),
('Salzach',3,['Hallein','Salzburg','Laufen','Burghausen',(12.94,48.25)]),
('Naab',3,['Weiden','Nabburg','Schwandorf','Burglengenfeld','Regensburg']),
('Altmühl',3,['Gunzenhausen','Treuchtlingen','Eichstätt',(11.47,49.03),'Kelheim']),
('Maas',2,['Namur','Liège','Maastricht','Roermond','Venlo','Gennep']),
('Vltava',2,['České Budějovice','Týn nad Vltavou','Prague','Mělník']),
('Aare',3,['Bern','Solothurn','Olten','Aarau','Brugg','Waldshut-Tiengen']),
]
ali={'München':'Munich','Magdeburg':'Magdeburg'}
def near(pt):
    d,i=T.query((pt[0]*KX*111.3,pt[1]*111.3)); return i,d
out=[]
for name,w,wp in R:
    path=[]; pts=[]
    for n in wp:
        try: pts.append(find(ali.get(n,n) if isinstance(n,str) else n))
        except Exception as e: print(name,e)
    ids=[near(p) for p in pts]
    # Wegpunkt = nächstgelegener Gewässerpunkt; Kosten bevorzugen dichte Ketten
    bad=0
    for (a,_),(b,_) in zip(ids,ids[1:]):
        L=math.dist(Q[a],Q[b]); W=max(9,.5*L)
        def off(p,A=Q[a],B=Q[b]):
            u=((p[0]-A[0])*(B[0]-A[0])+(p[1]-A[1])*(B[1]-A[1]))/(L*L or 1); u=max(0,min(1,u))
            return math.hypot(p[0]-A[0]-u*(B[0]-A[0]),p[1]-A[1]-u*(B[1]-A[1]))
        D={a:0};pr={};h=[(0,a)];done=set()
        while h:
            d,u=heapq.heappop(h)
            if u in done: continue
            done.add(u)
            if u==b: break
            for v in T.query_ball_point(Q[u],13):
                if v in done or off(Q[v])>W: continue
                nd=d+math.dist(Q[u],Q[v])**1.7
                if nd<D.get(v,1e18): D[v]=nd;pr[v]=u;heapq.heappush(h,(nd,v))
        if b not in pr and a!=b: print(name,'Lücke',P[a],P[b]); path+=[b]; continue
        q=[b]
        while q[-1]!=a: q.append(pr[q[-1]])
        q=q[::-1]; path+=q if not path else q[1:]
    # Hin-und-zurück-Stiche an Wegpunkten entfernen
    seen={};clean=[]
    for i in path:
        if i in seen:
            for j in clean[seen[i]+1:]: seen.pop(j,None)
            clean=clean[:seen[i]+1]
        else: seen[i]=len(clean);clean.append(i)
    gaps=max(math.dist(Q[a],Q[b]) for a,b in zip(clean,clean[1:]))
    print(f'{name}:{len(clean)}/{gaps:.0f}km',end=' ')
    out.append([name,w,[P[i] for i in clean]])
m=json.load(open('leine-oker.json'))
for n in ('leine','oker'): out.append([n.title(),3,m[n]])
json.dump(out,open('rivers-de.json','w'))
