Scripts that build `game/locations/howe-sound` from open data (run in this order; downloads go to `~/data`):
`fetch_dem.py`, `fetch_buildings.py`, `lc.py`, `bands.py <inner|outer> <B02|B03|B04>`, `dem.py`, `bake.py`, `albedo.py`, `buildings.py`. Then `node streets.mjs` makes `streets.bin` (streets, rails, paved land and piers); it needs only Node.

Sources: Terrain Tiles on AWS (Mapzen; includes CDEM © Natural Resources Canada, USGS 3DEP, SRTM), Copernicus Sentinel-2 L2A (2022, 2024),
ESA WorldCover 2021 (CC BY 4.0), Overture Maps buildings (© OpenStreetMap contributors and others, ODbL),
OpenStreetMap streets, land use and piers through the Overpass API (© OpenStreetMap contributors, ODbL).
