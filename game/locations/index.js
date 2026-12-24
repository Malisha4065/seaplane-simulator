// Registry of places to fly. Each entry points at a self-contained data folder with the same file set.
const D = Math.PI / 180;
export const LOCATIONS = [{
  id: 'howe-sound', name: 'Vancouver & Howe Sound', region: 'British Columbia, Canada', path: './locations/howe-sound/', bytes: 34366527, buildings: 304435,
  starts: [
    { id: 'harbour', name: 'Vancouver Harbour', note: 'Downtown seaplane base', x: 10134, z: 22879, h: 75 * D },
    { id: 'english', name: 'English Bay', note: 'Open water, freighters at anchor', x: 4300, z: 22700, h: 285 * D },
    { id: 'horseshoe', name: 'Horseshoe Bay', note: 'Mouth of Howe Sound', x: -1500, z: 12600, h: 345 * D },
    { id: 'gibsons', name: 'Gibsons', note: 'West side islands', x: -17783, z: 10927, h: 60 * D },
    { id: 'porteau', name: 'Porteau Cove', note: 'Fjord walls on both sides', x: 412, z: -6216, h: 0 },
    { id: 'squamish', name: 'Squamish', note: 'Silty water under the Chief', x: 4300, z: -18400, h: 255 * D },
    { id: 'indian', name: 'Indian Arm', note: 'Narrow and steep', x: 22700, z: 19158, h: 45 * D },
  ],
  labels: [['Vancouver', 11500, 25400], ['English Bay', 3200, 23800], ['West Vancouver', 5000, 17600], ['Bowen Island', -8800, 13800], ['Gambier Island', -9800, 3000], ['Anvil Island', -4000, -3600], ['Gibsons', -20400, 12200], ['Horseshoe Bay', 1200, 13700], ['Squamish', 8200, -21500], ['Indian Arm', 27200, 9000], ['Capilano Lake', 9000, 11300], ['Clowhom Lake', -17500, -26500], ['Strait of Georgia', -19000, 22500], ['Howe Sound', -900, 5200], ['Garibaldi', 28500, -24500]],
  bridge: { a: [7985, 20685], b: [8146, 20174] }, 
  // h: direction of the end away from the hut; sides: where an aircraft can lie alongside (-1 left, 1 right); clear: mapped piers closer than this are left out
  docks: [
    { id: 'harbour', name: 'Vancouver Harbour dock', x: 10153, z: 22913, h: 75 * D, len: 74, sides: [-1], fingers: true, clear: 60 },
    { id: 'gibsons', name: 'Gibsons dock', x: -18392, z: 10916, h: 0, len: 46, sides: [1, -1], walk: [-54, 19], clear: 40 },
    { id: 'bowen', name: 'Bowen Island dock', x: -5708, z: 14104, h: 0, len: 40, sides: [1, -1], walk: [-56, 15], clear: 40 },
    { id: 'porteau', name: 'Porteau Cove dock', x: 1030, z: -6560, h: 0, len: 46, sides: [-1], walk: [58, 6], clear: 40 },
    { id: 'squamish', name: 'Squamish dock', x: 5915, z: -20500, h: 0, len: 46, sides: [1], walk: [-58, 6], clear: 60 },
    { id: 'clowhom', name: 'Clowhom Lake dock', x: -17300, z: -27316, h: 90 * D, len: 36, sides: [-1], walk: [58, 5], clear: 40 },
  ],
  // from, to: dock ids; kg: load; par: target time in seconds; fragile: harm counts this many times over and the landing has to be softer
  missions: [
    { id: 'bowen-groceries', name: 'Groceries to Bowen Island', kind: 'Short', from: 'harbour', to: 'bowen', cargo: 'groceries', kg: 70, par: 11 * 60,
      brief: 'The ferry is out of service and the island shop needs fresh food. It is a short hop past the bridge and along the north shore, with a light load and calm water. A good first trip.',
      weather: { time: 10.5, cloud: .2, wind: 4, dir: 270, haze: 1 } },
    { id: 'gibsons-parts', name: 'Boat parts to Gibsons', kind: 'Full load', from: 'harbour', to: 'gibsons', cargo: 'boat parts', kg: 190, par: 16 * 60,
      brief: 'A boatyard in Gibsons is waiting for 190 kg of engine parts. That is a full load, so expect a longer take-off run and a slower climb. Follow the coast past West Vancouver and Bowen Island.',
      weather: { time: 9.2, cloud: .3, wind: 5, dir: 80, haze: 1.1 } },
    { id: 'porteau-generator', name: 'Generator to Porteau Cove', kind: 'Heavy', from: 'harbour', to: 'porteau', cargo: 'generator parts', kg: 300, par: 19 * 60,
      brief: 'The campsite has lost power and needs 300 kg of generator parts, well over a normal full load. Expect a long take-off run and a slow climb. The wind is from the south, so fly past the dock and land back towards it.',
      weather: { time: 14, cloud: .45, wind: 6, dir: 190, haze: 1 } },
    { id: 'harbour-samples', name: 'Blood samples from Gibsons', kind: 'Urgent', from: 'gibsons', to: 'harbour', cargo: 'blood samples', kg: 15, par: 14 * 60,
      brief: 'The clinic in Gibsons has samples that must reach the hospital in Vancouver quickly. The aircraft is light, but the clock is tight. Land close to the dock, because a long taxi costs minutes.',
      weather: { time: 18.8, cloud: .4, wind: 5, dir: 100, haze: 1.3 } },
    { id: 'squamish-mirror', name: 'Telescope mirror to Squamish', kind: 'Fragile', from: 'harbour', to: 'squamish', cargo: 'telescope mirror', kg: 90, par: 23 * 60, fragile: 2,
      brief: 'A school in Squamish has bought a glass mirror for its telescope. Every bump counts double, so touch down softly. The sound bends to the right just before the town, and a light wind blows down the valley.',
      weather: { time: 9.8, cloud: .3, wind: 6, dir: 20, haze: .9 } },
    { id: 'clowhom-supplies', name: 'Supplies to Clowhom Lake', kind: 'Remote', from: 'harbour', to: 'clowhom', cargo: 'camp supplies', kg: 140, par: 32 * 60,
      brief: 'A fishing camp on a mountain lake needs food and fuel. The straight route crosses ridges of about 5,300 feet, so start climbing early. The lake lies between steep walls, 190 feet above the sea.',
      weather: { time: 11.5, cloud: .25, wind: 3, dir: 280, haze: .8 } },
  ],
  ships: [[3000, 23600, 1.2], [1500, 22500, 1.5], [4300, 24000, 1.0], [600, 24100, 1.35], [1700, 23500, 1.1], [13500, 22500, 1.5], [18900, 22000, 1.65]],
  credits: 'Elevation: Terrain Tiles (Mapzen), with data from Natural Resources Canada and USGS. Imagery: modified Copernicus Sentinel data 2022, 2024. Land cover: © ESA WorldCover 2021, CC BY 4.0. Buildings: Overture Maps, © OpenStreetMap contributors, ODbL. Streets, yards and docks: © OpenStreetMap contributors, ODbL.',
}];
