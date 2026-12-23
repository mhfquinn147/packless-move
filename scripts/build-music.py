#!/usr/bin/env python3
"""Builds music-uk.json: UK places where well-known bands formed, from Wikidata (CC0).

Each entry: {"name", "place", "lat", "lon", "year", "id", "links", "spotify"}. "spotify" is the
act's Spotify artist ID (Wikidata P1902) when known, so the app can play it directly. Only acts with at least
MIN_LINKS Wikipedia language editions are kept, so the list stays to names people know.

Usage: build-music.py out_dir
"""
import json, os, sys, time, urllib.parse, urllib.request, datetime

ENDPOINT = "https://query.wikidata.org/sparql"
UA = "MusicNavDataBuilder/1.0 (+https://github.com/mhfquinn147/packless-move)"
MIN_LINKS = 2
# Musical group and its common kinds (rock band, pop group, boy band, girl group, hip hop group, duo, ...)
KINDS = ["Q215380", "Q5741069", "Q9212979", "Q216337", "Q2088357", "Q641066", "Q3046146", "Q56816954", "Q105543609"]

QUERY = """
SELECT ?act ?actLabel ?placeLabel ?coord ?inception ?links ?spotify WHERE {
  VALUES ?kind { %s }
  ?act wdt:P31 ?kind ;
       wdt:P740 ?place ;
       wikibase:sitelinks ?links .
  FILTER(?links >= %d)
  ?place wdt:P17 wd:Q145 ;
         wdt:P625 ?coord .
  OPTIONAL { ?act wdt:P571 ?inception . }
  OPTIONAL { ?act wdt:P1902 ?spotify . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
""" % (" ".join("wd:" + k for k in KINDS), MIN_LINKS)


def fetch():
    url = ENDPOINT + "?" + urllib.parse.urlencode({"query": QUERY, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)["results"]["bindings"]
        except Exception as e:
            print("attempt", attempt + 1, "failed:", e)
            time.sleep(20 * (attempt + 1))
    raise SystemExit("Wikidata didn't answer")


def main(out):
    rows = fetch()
    acts = {}
    for b in rows:
        coord = b["coord"]["value"]  # "Point(lon lat)"
        try:
            lon, lat = (float(x) for x in coord[coord.index("(") + 1:coord.index(")")].split())
        except Exception:
            continue
        aid = b["act"]["value"].rsplit("/", 1)[-1]
        name = b["actLabel"]["value"]
        if name == aid:  # no English label
            continue
        year = None
        if "inception" in b:
            try:
                year = int(b["inception"]["value"].lstrip("+")[:4])
            except Exception:
                pass
        links = int(b["links"]["value"])
        spotify = b.get("spotify", {}).get("value") or None
        if spotify and not (len(spotify) == 22 and spotify.isalnum()):
            spotify = None
        prev = acts.get(aid)
        if prev and prev["links"] >= links:
            if spotify and not prev.get("spotify"):
                prev["spotify"] = spotify
            continue
        acts[aid] = {"id": aid, "name": name, "place": b["placeLabel"]["value"], "lat": round(lat, 5),
                     "lon": round(lon, 5), "year": year, "links": links, "spotify": spotify}
    items = sorted(acts.values(), key=lambda a: -a["links"])
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "music-uk.json"), "w", encoding="utf-8") as f:
        json.dump({"v": 1, "built": datetime.date.today().isoformat(),
                   "source": "Wikidata (CC0)", "acts": items}, f, ensure_ascii=False, separators=(",", ":"))
    print(len(items), "acts in", len({a["place"] for a in items}), "places;", sum(1 for a in items if a.get("spotify")), "with a Spotify link")
    for a in items[:15]:
        print(" ", a["name"], "-", a["place"], a["year"])


if __name__ == "__main__":
    main(sys.argv[1])
