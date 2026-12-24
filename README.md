# Seaplane Simulator

A seaplane flight simulator that runs in a desktop browser. The first location is Vancouver Harbour and
Howe Sound in British Columbia, about 65 km across, built from real elevation, satellite, building and street data.

![Flying north up Howe Sound under broken cloud](docs/screenshots/howe-sound.jpg)

| Coal Harbour marinas | Over the city streets |
| --- | --- |
| ![Docks in Coal Harbour with downtown Vancouver behind](docs/screenshots/marina.jpg) | ![Streets, yards and houses in east Vancouver](docs/screenshots/city-streets.jpg) |

| Vancouver at sunset | Above the clouds | In the cockpit |
| --- | --- | --- |
| ![Stanley Park and downtown Vancouver at sunset](docs/screenshots/sunset-harbour.jpg) | ![Cloud tops over Bowen Island](docs/screenshots/above-the-clouds.jpg) | ![Instrument panel and view over Howe Sound](docs/screenshots/cockpit.jpg) |

## Play

You need [Node.js](https://nodejs.org) 18 or newer and a browser with WebGL 2. There is nothing to install or build.

```bash
node serve.mjs
```

Then open http://localhost:8123. Press `H` in flight for the full list of keys.

| Action | Keys |
| --- | --- |
| Nose up / down | `S` / `W` |
| Bank left / right | `A` / `D` |
| Rudder and water steering | `Q` / `E` |
| Throttle up / down | `R` / `F` |
| Flaps up / down | `[` / `]` |
| Water rudders | `G` |
| Engine start / stop | `I` |
| Change view | `C` |
| Menu and map | `M` |

**Take off:** raise the water rudders (`G`), press `]` twice for flap, hold `R` for full throttle and hold `S`
until the nose rises. Ease off as the floats start to skim, then lift off at about 55 to 60 knots.

**Land:** use the same flap, fly the approach at about 65 knots, and raise the nose gently just above the water.

**Missions:** pick Missions in the menu for one of six deliveries, each with a target time and up to three stars. They range from
a short hop to Bowen Island to a mountain lake half an hour away. The panel at the top left gives the distance and the heading
to steer. To unload, come alongside the dock below 6 knots.

## Develop

- `game/` is the whole game: plain JavaScript modules and three.js, with no build step.
- `npm test` runs the flight tests (take-off, climb, cruise, stall, glide, landing) and the mission tests without a browser.
- `tools/` holds the scripts that made the location from open data.

## Credits

- Elevation: Terrain Tiles on AWS (Mapzen), with data from Natural Resources Canada and USGS
- Imagery: contains modified Copernicus Sentinel data 2022, 2024
- Land cover: © ESA WorldCover project 2021, contains modified Copernicus Sentinel data, CC BY 4.0
- Streets, land use and piers: © OpenStreetMap contributors, available under the Open Database License (ODbL)
- Buildings: Overture Maps Foundation, © OpenStreetMap contributors, available under the
  [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/)
- [three.js](https://threejs.org), MIT licence, in `game/lib`
