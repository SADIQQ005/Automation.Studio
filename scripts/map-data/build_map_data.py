"""Builds the bundled world data for the map module from Natural Earth (public domain).

Countries are simplified with a topology-aware Douglas-Peucker pass: shared
borders are split at junctions and simplified identically in both
neighbouring countries, so borders still meet exactly after simplification.
Coordinates are delta-encoded integers (thousandths of a degree).
"""
import json, sys, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shp import read_dbf, read_shp
from simplify import simplify_rings, ring_area, dp
# Usage: python3 scripts/map-data/build_map_data.py <folder with the unzipped Natural Earth files> [tolerance]
# Needs: ne_10m_admin_0_countries, ne_50m_populated_places, ne_50m_rivers_lake_centerlines (.shp + .dbf)
NE=os.path.join(sys.argv[1], '') if len(sys.argv)>1 else './natural-earth/'
TOL=float(sys.argv[2]) if len(sys.argv)>2 else 0.01
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'core', 'map', 'data')
DEC=3
def rnd(p): return [round(p[0],DEC), round(p[1],DEC)]
recs=read_dbf(NE+'ne_10m_admin_0_countries.dbf'); shapes=read_shp(NE+'ne_10m_admin_0_countries.shp')
rings=[]; owner=[]
for ci,sh in enumerate(shapes):
    for r in sh[1]:
        if r[0]!=r[-1]: r=r+[r[0]]
        rings.append(r); owner.append(ci)
simp=simplify_rings(rings,TOL)
countries=[]
by=[[] for _ in shapes]
for ri,(orig,s) in enumerate(zip(rings,simp)):
    r = s
    if r is None:
        if abs(ring_area(orig))<0.002: continue
        r=orig if len(orig)<=8 else orig[::max(1,len(orig)//6)]+[orig[0]]
    r=[rnd(p) for p in r]
    # dedupe consecutive
    d=[r[0]]
    for p in r[1:]:
        if p!=d[-1]: d.append(p)
    if len(d)<4: continue
    by[owner[ri]].append((d, ring_area(orig)))
def enc(r):
    out=[]; px=py=0
    for x,y in r:
        ix=round(x*1000); iy=round(y*1000)
        out.append(ix-px); out.append(iy-py); px,py=ix,iy
    return out
def clean(s): return (s or '').strip()
for ci,rec in enumerate(recs):
    rs=by[ci]
    if not rs:
        big=max(shapes[ci][1], key=lambda r: len(r))
        step=max(1,len(big)//24)
        r=[rnd(p) for p in big[::step]]
        if r[0]!=r[-1]: r.append(r[0])
        rs=[(r,-1.0)]
    # shapefile: outer rings clockwise (negative area in x/y with standard formula), holes ccw
    polys=[]; 
    for r,a in rs:
        if a<0: polys.append([r])
        else:
            if polys: polys[-1].append(r)
            else: polys.append([r])
    # GeoJSON/d3 expects exterior ring clockwise in spherical sense = shapefile order works with d3 (d3 uses clockwise exterior)
    cid=clean(rec['ADM0_A3'])
    iso3=clean(rec['ISO_A3']); iso3eh=clean(rec.get('ISO_A3_EH'))
    if iso3=='-99': iso3=iso3eh if iso3eh!='-99' else ''
    iso2=clean(rec['ISO_A2']); 
    if iso2=='-99': iso2=clean(rec.get('ISO_A2_EH')); 
    if iso2=='-99' or len(iso2)!=2: iso2=''
    if cid=='TWN': iso2='TW'
    countries.append({
        'id': cid, 'name': clean(rec['NAME']), 'long': clean(rec['NAME_LONG']), 'admin': clean(rec['ADMIN']),
        'iso3': iso3, 'iso2': iso2, 'continent': clean(rec['CONTINENT']), 'region': clean(rec['REGION_UN']),
        'sub': clean(rec['SUBREGION']), 'c7': int(rec['MAPCOLOR7'] or 1), 'c9': int(rec['MAPCOLOR9'] or 1),
        'lx': round(rec['LABEL_X'],3), 'ly': round(rec['LABEL_Y'],3), 'rank': int(rec['LABELRANK'] or 5),
        'alt': clean(rec.get('NAME_ALT')), 'formal': clean(rec.get('FORMAL_EN')), 'sov': clean(rec.get('SOVEREIGNT')),
        'p': [[enc(r) for r in poly] for poly in polys],
    })
pts=sum(len(r)//2 for c in countries for poly in c['p'] for r in poly)
print('countries',len(countries),'points',pts, file=sys.stderr)
json.dump(countries, open(os.path.join(OUT,'countries.json'),'w'), separators=(',',':'))


# ---- places and rivers ----
from simplify import dp
p=read_dbf(NE+'ne_50m_populated_places.dbf')
places=[]
for r in p:
    cap = (r['FEATURECLA'] or '').strip() == 'Admin-0 capital'
    places.append({'n': r['NAME'], 'c': r['ADM0_A3'], 'x': round(r['LONGITUDE'],3), 'y': round(r['LATITUDE'],3), 'pop': int(r['POP_MAX'] or 0), 'cap': 1 if cap else 0})
places.sort(key=lambda q: -q['pop'])
json.dump(places, open(os.path.join(OUT,'places.json'),'w'), separators=(',',':'))
rv=read_dbf(NE+'ne_50m_rivers_lake_centerlines.dbf'); rs=read_shp(NE+'ne_50m_rivers_lake_centerlines.shp')
def enc(r):
    out=[]; px=py=0
    for x,y in r:
        ix=round(x*1000); iy=round(y*1000); out.append(ix-px); out.append(iy-py); px,py=ix,iy
    return out
rivers=[]
for rec,sh in zip(rv,rs):
    if not sh: continue
    lines=[enc(dp(l,0.02)) for l in sh[1] if len(l)>=2]
    rivers.append({'n': rec.get('name') or '', 'r': int(rec.get('scalerank') or 10), 'l': lines})
json.dump(rivers, open(os.path.join(OUT,'rivers.json'),'w'), separators=(',',':'))
print(len(places), len(rivers))
