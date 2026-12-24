#!/usr/bin/env python3
"""Builds films-uk.json: UK places where well-known films and TV series were shot, from Wikidata (CC0).

Each entry: {"film", "year", "place", "lat", "lon", "id", "links", "town"}. One entry per film and place.
Only films with at least MIN_LINKS Wikipedia language editions are kept, so the list stays to
titles people know. Counties, regions and countries are left out. Cities and big towns are kept with
"town": true, said once as you arrive ("films shot here include…"); a castle or street is said as you pass.

Usage: build-films.py out_dir
"""
import json, os, sys, time, urllib.parse, urllib.request, datetime

ENDPOINT = "https://query.wikidata.org/sparql"
UA = "MusicNavDataBuilder/1.0 (+https://github.com/mhfquinn147/packless-move)"
MIN_LINKS = 4
MAX_POPULATION = 60000
# Too big to be "near here": countries, the UK's nations, regions, counties, cities.
TOO_BIG = ["Q6256", "Q3624078", "Q3336843", "Q48091", "Q180673", "Q1187580", "Q769603",
           "Q211690", "Q21451686", "Q15060255", "Q202216", "Q23058", "Q5119"]
# Cities and big towns: kept, but marked "town" so the app says "films shot here include…" as you arrive.
CITY = {"Q515", "Q1549591", "Q1637706"}

QUERY = """
SELECT ?film ?filmLabel ?loc ?locLabel ?coord ?date ?links ?pop ?city WHERE {
  VALUES ?kind { wd:Q11424 wd:Q24869 wd:Q5398426 wd:Q21191270 }
  ?film wdt:P31 ?kind ;
        wdt:P915 ?loc ;
        wikibase:sitelinks ?links .
  FILTER(?links >= %d)
  ?loc wdt:P17 wd:Q145 ;
       wdt:P625 ?coord .
  FILTER NOT EXISTS { VALUES ?big { %s } ?loc wdt:P31 ?big . }
  OPTIONAL { ?loc wdt:P1082 ?pop . }
  OPTIONAL { VALUES ?city { wd:Q515 wd:Q1549591 wd:Q1637706 } ?loc wdt:P31 ?city . }
  OPTIONAL { ?film wdt:P577 ?date . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
""" % (MIN_LINKS, " ".join("wd:" + k for k in TOO_BIG))


def fetch():
    url = ENDPOINT + "?" + urllib.parse.urlencode({"query": QUERY, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.load(r)["results"]["bindings"]
        except Exception as e:
            print("attempt", attempt + 1, "failed:", e)
            time.sleep(20 * (attempt + 1))
    raise SystemExit("Wikidata didn't answer")


def main(out):
    rows = fetch()
    items = {}
    for b in rows:
        try:
            coord = b["coord"]["value"]
            lon, lat = (float(x) for x in coord[coord.index("(") + 1:coord.index(")")].split())
        except Exception:
            continue
        if not (49.8 <= lat <= 61 and -8.7 <= lon <= 2):
            continue
        pop = b.get("pop", {}).get("value")
        town = "city" in b
        try:
            if pop and float(pop) > MAX_POPULATION:
                town = True
        except ValueError:
            pass
        fid = b["film"]["value"].rsplit("/", 1)[-1]
        lid = b["loc"]["value"].rsplit("/", 1)[-1]
        film, place = b["filmLabel"]["value"], b["locLabel"]["value"]
        if film == fid or place == lid:  # no English label
            continue
        year = None
        d = b.get("date", {}).get("value", "")
        if len(d) >= 4 and d[:4].isdigit():
            year = int(d[:4])
        key = fid + ":" + lid
        prev = items.get(key)
        if prev:
            prev["town"] = prev["town"] or town
            if year and (not prev["year"] or year < prev["year"]):
                prev["year"] = year
            continue
        items[key] = {"id": fid, "film": film, "year": year, "place": place, "lat": round(lat, 5), "lon": round(lon, 5),
                      "links": int(b["links"]["value"]), "town": town}
    # Places used by very many films (a whole town filed as a location) say little: keep the best-known 6.
    by_place = {}
    for it in items.values():
        by_place.setdefault(it["place"], []).append(it)
    keep = []
    for lst in by_place.values():
        keep += sorted(lst, key=lambda x: -x["links"])[:(12 if lst[0]["town"] else 6)]
    keep.sort(key=lambda x: (-x["links"], x["film"]))
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "films-uk.json"), "w") as f:
        json.dump({"source": "Wikidata (CC0)", "built": datetime.date.today().isoformat(), "films": keep}, f, separators=(",", ":"))
    print(len(keep), "film locations,", len({k["id"] for k in keep}), "films,", len(by_place), "places")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "out")
