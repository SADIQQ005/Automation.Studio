import struct
def read_dbf(path):
    with open(path,'rb') as f:
        data=f.read()
    n=struct.unpack('<I',data[4:8])[0]; hlen=struct.unpack('<H',data[8:10])[0]; rlen=struct.unpack('<H',data[10:12])[0]
    fields=[]; off=32
    while data[off]!=0x0D:
        name=data[off:off+11].split(b'\0')[0].decode(); typ=chr(data[off+11]); flen=data[off+16]; dec=data[off+17]
        fields.append((name,typ,flen,dec)); off+=32
    recs=[]
    for i in range(n):
        r=data[hlen+i*rlen: hlen+(i+1)*rlen]; p=1; rec={}
        for name,typ,flen,dec in fields:
            raw=r[p:p+flen]; p+=flen
            s=raw.decode('utf-8','replace').replace('\x00','').strip()
            if typ in 'NF':
                try: rec[name]=float(s) if s else None
                except: rec[name]=None
            else: rec[name]=s
        recs.append(rec)
    return recs
def read_shp(path):
    with open(path,'rb') as f: data=f.read()
    off=100; shapes=[]
    while off < len(data):
        num,clen=struct.unpack('>II',data[off:off+8]); off+=8
        rec=data[off:off+clen*2]; off+=clen*2
        st=struct.unpack('<i',rec[:4])[0]
        if st==0: shapes.append(None); continue
        if st in (1,11,21):
            x,y=struct.unpack('<dd',rec[4:20]); shapes.append(('point',(x,y))); continue
        nparts,npts=struct.unpack('<ii',rec[36:44])
        parts=list(struct.unpack('<%di'%nparts,rec[44:44+4*nparts]))
        po=44+4*nparts
        pts=struct.unpack('<%dd'%(2*npts),rec[po:po+16*npts])
        pts=[(pts[2*i],pts[2*i+1]) for i in range(npts)]
        parts.append(npts)
        rings=[pts[parts[i]:parts[i+1]] for i in range(nparts)]
        shapes.append(('poly' if st in (5,15,25) else 'line', rings))
    return shapes
