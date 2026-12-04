"""
Turns Natural Earth's states and provinces into the border lines the maps draw between states.

From naturalearthdata.com, "Admin 1 - States, Provinces", download either zip into Downloads:
  - the states themselves (ne_10m_admin_1_states_provinces.zip): the borders are the edges two states
    of the same country share, so coastlines and country borders are left out, or
  - the boundary lines (ne_10m_admin_1_states_provinces_lines.zip).
Then run from the Automation.Studio folder:

    python3 scripts/state_lines.py ~/Downloads/ne_10m_admin_1_states_provinces.zip

It writes geojson/ne_10m_admin_1_states_provinces_lines.geojson (lines thinned a little so the file
stays small) and, from the states zip, geojson/ne_10m_admin_1_states_provinces_shapes.geojson (each
state's own shape, for drawing a district's border or a state beside a country). Needs nothing but Python 3.
"""
import json
import os
import struct
import sys
import zipfile
from collections import defaultdict

TOLERANCE = 0.004  # degrees, about 400 m: finer than any line is ever drawn on screen


def read_shapes(data: bytes):
    """Every record of a polyline or polygon shapefile (.shp): its parts as lists of (lon, lat)."""
    records = []
    pos = 100
    while pos + 8 <= len(data):
        _, length = struct.unpack('>ii', data[pos:pos + 8])
        content = data[pos + 8:pos + 8 + length * 2]
        pos += 8 + length * 2
        parts_out = []
        if len(content) >= 44 and struct.unpack('<i', content[:4])[0] in (3, 5, 13, 15, 23, 25):
            num_parts, num_points = struct.unpack('<ii', content[36:44])
            parts = list(struct.unpack(f'<{num_parts}i', content[44:44 + 4 * num_parts]))
            start = 44 + 4 * num_parts
            flat = struct.unpack(f'<{num_points * 2}d', content[start:start + 16 * num_points])
            points = list(zip(flat[0::2], flat[1::2]))
            for i, first in enumerate(parts):
                last = parts[i + 1] if i + 1 < len(parts) else num_points
                if last - first >= 2:
                    parts_out.append(points[first:last])
        records.append(parts_out)
    return records


def read_dbf_column(data: bytes, wanted: str):
    """One text column of a .dbf table, one value per record."""
    count, header_len, record_len = struct.unpack('<IHH', data[4:12])
    fields = []
    pos = 32
    offset = 1
    while data[pos] != 0x0D:
        name = data[pos:pos + 11].split(b'\0')[0].decode('ascii', 'replace')
        size = data[pos + 16]
        fields.append((name.lower(), offset, size))
        offset += size
        pos += 32
    field = next((f for f in fields if f[0] == wanted.lower()), None)
    if not field:
        return None
    _, off, size = field
    return [data[header_len + i * record_len + off: header_len + i * record_len + off + size].decode('utf-8', 'replace').strip('\x00 ') for i in range(count)]


def shared_borders(records, countries):
    """The edges two states of the same country both have: the borders between states, as lines."""
    key = lambda p: (round(p[0], 6), round(p[1], 6))
    owners = defaultdict(set)
    for index, parts in enumerate(records):
        for ring in parts:
            for a, b in zip(ring, ring[1:]):
                ka, kb = key(a), key(b)
                if ka != kb:
                    owners[(ka, kb) if ka < kb else (kb, ka)].add(index)
    inner = set()
    for edge, who in owners.items():
        if len(who) >= 2 and (countries is None or len({countries[i] for i in who}) == 1):
            inner.add(edge)
    # Join the edges end to end into lines.
    links = defaultdict(list)
    for a, b in inner:
        links[a].append(b)
        links[b].append(a)
    used = set()
    lines = []
    def walk(start, nxt):
        line = [start, nxt]
        used.add((start, nxt) if start < nxt else (nxt, start))
        here = nxt
        while len(links[here]) == 2:
            following = next((n for n in links[here] if ((here, n) if here < n else (n, here)) not in used), None)
            if following is None:
                break
            used.add((here, following) if here < following else (following, here))
            line.append(following)
            here = following
        return line
    # Start from line ends and junctions first, then whatever loops are left.
    for point in list(links):
        if len(links[point]) != 2:
            for n in links[point]:
                if ((point, n) if point < n else (n, point)) not in used:
                    lines.append(walk(point, n))
    for point in list(links):
        for n in links[point]:
            if ((point, n) if point < n else (n, point)) not in used:
                lines.append(walk(point, n))
    return lines


def thin(points, tolerance=TOLERANCE):
    """Douglas-Peucker: drops points that sit within the tolerance of the line between their neighbours."""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = points[a]
        bx, by = points[b]
        dx, dy = bx - ax, by - ay
        span = (dx * dx + dy * dy) ** 0.5
        far, index = 0.0, -1
        for i in range(a + 1, b):
            px, py = points[i]
            d = abs(dy * (px - ax) - dx * (py - ay)) / span if span else ((px - ax) ** 2 + (py - ay) ** 2) ** 0.5
            if d > far:
                far, index = d, i
        if far > tolerance and index > 0:
            keep[index] = True
            stack.append((a, index))
            stack.append((index, b))
    return [p for p, k in zip(points, keep) if k]


def ring_area(ring):
    return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]))) / 2


def write_shapes(records, dbf):
    """Every state's own shape, thinned, for the maps and cards that draw a state (a district's border,
    Alaska beside Libya): geojson/ne_10m_admin_1_states_provinces_shapes.geojson."""
    names = read_dbf_column(dbf, 'name')
    english = read_dbf_column(dbf, 'name_en') or names
    countries = read_dbf_column(dbf, 'adm0_a3')
    features = []
    for index, parts in enumerate(records):
        polygons = []
        rings = sorted(parts, key=ring_area, reverse=True)
        for n, ring in enumerate(rings):
            # Islands smaller than about 20 km across are left out (the biggest piece always stays).
            if n > 0 and ring_area(ring) < 0.03:
                continue
            thinned = [(round(x, 3), round(y, 3)) for x, y in thin(ring, 0.01)]
            if len(thinned) >= 4:
                polygons.append([thinned])
        if not polygons:
            continue
        features.append({
            'type': 'Feature',
            'properties': {'name': names[index], 'name_en': english[index], 'adm0_a3': countries[index]},
            'geometry': {'type': 'MultiPolygon', 'coordinates': polygons},
        })
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(here, 'geojson', 'ne_10m_admin_1_states_provinces_shapes.geojson')
    with open(out, 'w') as f:
        json.dump({'type': 'FeatureCollection', 'features': features}, f, separators=(',', ':'))
    print(f'{len(features)} state shapes; wrote {out} ({os.path.getsize(out) // 1024} KB)')


def main():
    source = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Downloads/ne_10m_admin_1_states_provinces.zip')
    dbf = None
    if source.endswith('.zip'):
        with zipfile.ZipFile(source) as z:
            shp = next(n for n in z.namelist() if n.lower().endswith('.shp'))
            data = z.read(shp)
            dbf_name = next((n for n in z.namelist() if n.lower().endswith('.dbf')), None)
            dbf = z.read(dbf_name) if dbf_name else None
    else:
        data = open(source, 'rb').read()
    shape_type = struct.unpack('<i', data[32:36])[0]
    records = read_shapes(data)
    if shape_type in (5, 15, 25):
        countries = read_dbf_column(dbf, 'adm0_a3') if dbf else None
        lines = shared_borders(records, countries)
        if dbf:
            write_shapes(records, dbf)
    else:
        lines = [part for parts in records for part in parts]
    features = []
    points_in = points_out = 0
    for line in lines:
        points_in += len(line)
        thinned = [(round(x, 3), round(y, 3)) for x, y in thin(line)]
        clean = [p for i, p in enumerate(thinned) if i == 0 or p != thinned[i - 1]]
        if len(clean) < 2:
            continue
        points_out += len(clean)
        features.append({'type': 'Feature', 'properties': {}, 'geometry': {'type': 'LineString', 'coordinates': clean}})
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(here, 'geojson', 'ne_10m_admin_1_states_provinces_lines.geojson')
    with open(out, 'w') as f:
        json.dump({'type': 'FeatureCollection', 'features': features}, f, separators=(',', ':'))
    print(f'{len(features)} lines, {points_in} points thinned to {points_out}; wrote {out} ({os.path.getsize(out) // 1024} KB)')


if __name__ == '__main__':
    main()
