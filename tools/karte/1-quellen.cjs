const C=require('./npm/node_modules/all-the-cities').filter(c=>c.loc.coordinates[0]>1.5&&c.loc.coordinates[0]<18.6&&c.loc.coordinates[1]>45.5&&c.loc.coordinates[1]<56.4);
require('fs').writeFileSync('cities.json',JSON.stringify(C.map(c=>[c.name,...c.loc.coordinates,c.population,c.country,c.featureCode])));
const fs=require('fs');const j=JSON.parse(fs.readFileSync('earth-waterbodies-100m/package/map.geo.json'));
const gs=j.type==='GeometryCollection'?j.geometries:j.features?j.features.map(f=>f.geometry):[j];
let out=[];for(const g of gs){for(const p of (g.type==='Polygon'?[g.coordinates]:g.coordinates)){const r=p[0];if(r.some(c=>c[0]>4.6&&c[0]<17.3&&c[1]>46.8&&c[1]<55.3))out.push(p)}}
console.log(out.length,out.map(p=>p[0].length).sort((a,b)=>b-a).slice(0,10));fs.writeFileSync('water-de.json',JSON.stringify(out));
