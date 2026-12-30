"""Makes public/regions-cz.json, the 14 Czech regions, from OpenStreetMap's borders (ODbL) as Overture Maps publishes them.

pip install pyarrow "shapely>=2.1" && python scripts/regions.py    (reads about 200 MB)
"""

import io
import json
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pyarrow.parquet as pq
from shapely import coverage_simplify, from_wkb, set_precision

HOME = "https://overturemaps-us-west-2.s3.amazonaws.com/"
DETAIL = 0.003   # degrees; higher is rougher
# The ids are in addresses (/region/JM), so they stay. By the official number of each region.
REGIONS = {"10": ("PR", "Prague"), "20": ("ST", "Central Bohemia"), "31": ("JC", "South Bohemia"), "32": ("PL", "Plzeň"),
           "41": ("KA", "Karlovy Vary"), "42": ("US", "Ústí nad Labem"), "51": ("LI", "Liberec"), "52": ("KR", "Hradec Králové"),
           "53": ("PA", "Pardubice"), "63": ("VY", "Vysočina"), "64": ("JM", "South Moravia"), "71": ("OL", "Olomouc"),
           "72": ("ZL", "Zlín"), "80": ("MO", "Moravia-Silesia")}


def get(url: str, **headers) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
        return r.read()


class Remote(io.RawIOBase):
    """A file on the web, read in pieces."""

    def __init__(self, url: str, size: int):
        self.url, self.size, self.at = url, size, 0

    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.at

    def seek(self, to, whence=0):
        self.at = to + (0, self.at, self.size)[whence]
        return self.at

    def read(self, n=-1):
        end = self.size if n < 0 else min(self.size, self.at + n)
        if end <= self.at:
            return b""
        data = get(self.url, Range=f"bytes={self.at}-{end - 1}")
        self.at += len(data)
        return data


def czech(file) -> list[dict]:
    parquet, found = pq.ParquetFile(Remote(HOME + file[0], int(file[1]))), []
    column = {parquet.schema.column(i).path: i for i in range(len(parquet.schema))}
    for g in range(parquet.num_row_groups):
        x0, x1, y0, y1 = (parquet.metadata.row_group(g).column(column[f"bbox.{c}"]).statistics for c in ("xmin", "xmax", "ymin", "ymax"))
        if x0.min < 18.9 and x1.max > 12 and y0.min < 51.1 and y1.max > 48.5:
            rows = parquet.read_row_group(g, columns=["country", "subtype", "class", "region", "sources", "geometry"]).to_pylist()
            found += [r for r in rows if (r["country"], r["subtype"], r["class"]) == ("CZ", "region", "land")]
    return found


release = max(re.findall(r"<Prefix>release/([^/<]+)/<", get(HOME + "?list-type=2&prefix=release/&delimiter=/").decode()))
listing = get(HOME + f"?list-type=2&prefix=release/{release}/theme=divisions/type=division_area/").decode()
with ThreadPoolExecutor(6) as pool:
    rows = [r for some in pool.map(czech, re.findall(r"<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>", listing)) for r in some]
rows.sort(key=lambda r: r["region"])
assert [r["region"][3:] for r in rows] == list(REGIONS), "not the 14 regions"
assert {s["dataset"] for r in rows for s in r["sources"]} == {"OpenStreetMap"}, "another source: check its licence"

# Neighbours keep the same border when it is made simpler.
shapes = set_precision(coverage_simplify([from_wkb(r["geometry"]) for r in rows], DETAIL), 0.0001, mode="pointwise")
features = [{"type": "Feature", "id": i, "properties": {"id": i, "name": name}, "geometry": s.__geo_interface__}
            for (i, name), s in zip(REGIONS.values(), shapes)]
Path(__file__).parents[1].joinpath("public/regions-cz.json").write_text(
    json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(release, sum(len(re.findall(r"\(", str(s.__geo_interface__["coordinates"]))) for s in shapes), "points")
