import math
from collections import defaultdict
def dp(points, tol):
    n=len(points)
    if n<3: return points[:]
    keep=[False]*n; keep[0]=keep[-1]=True
    stack=[(0,n-1)]; t2=tol*tol
    while stack:
        a,b=stack.pop()
        ax,ay=points[a]; bx,by=points[b]; dx=bx-ax; dy=by-ay; L=dx*dx+dy*dy
        best=-1; bi=-1
        for i in range(a+1,b):
            px,py=points[i]
            if L==0: d=(px-ax)**2+(py-ay)**2
            else:
                t=((px-ax)*dx+(py-ay)*dy)/L
                t=0 if t<0 else 1 if t>1 else t
                d=(px-ax-t*dx)**2+(py-ay-t*dy)**2
            if d>best: best=d; bi=i
        if best>t2:
            keep[bi]=True; stack.append((a,bi)); stack.append((bi,b))
    return [p for p,k in zip(points,keep) if k]
def key(p): return (round(p[0],7),round(p[1],7))
def ring_area(r):
    s=0
    for i in range(len(r)-1): s+=r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1]
    return s/2
def simplify_rings(all_rings, tol):
    """all_rings: list of rings (closed, first==last). Topology-aware: shared borders simplified identically."""
    member=defaultdict(set); starts=set()
    for ri,r in enumerate(all_rings):
        starts.add(key(r[0]))
        for p in r[:-1]: member[key(p)].add(ri)
    out=[]
    for ri,r in enumerate(all_rings):
        pts=r[:-1]; n=len(pts)
        if n<3: out.append(None); continue
        ks=[key(p) for p in pts]
        junc=[False]*n
        for i in range(n):
            k=ks[i]
            if k in starts: junc[i]=True; continue
            m=member[k]
            if member[ks[i-1]]!=m or member[ks[(i+1)%n]]!=m: junc[i]=True
        J=[i for i in range(n) if junc[i]]
        if not J: J=[0]
        res=[]
        for jj in range(len(J)):
            a=J[jj]; b=J[(jj+1)%len(J)]
            if len(J)==1: seg=[pts[(a+i)%n] for i in range(n)]+[pts[a]]
            else:
                seg=[]; i=a
                while True:
                    seg.append(pts[i])
                    if i==b: break
                    i=(i+1)%n
            # canonical direction
            rev = key(seg[0])>key(seg[-1]) or (key(seg[0])==key(seg[-1]) and len(seg)>2 and key(seg[1])>key(seg[-2]))
            s2=seg[::-1] if rev else seg
            simp=dp(s2,tol)
            if rev: simp=simp[::-1]
            res.extend(simp[:-1])
        res.append(res[0])
        out.append(res if len(res)>=4 else None)
    return out
