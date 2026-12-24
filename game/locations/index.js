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
    { id: 'gibsons', name: 'Gibsons dock', x: -18392, z: 10916, h: 0, len: 46, sides: [-1, 1], walk: [-54, 19], clear: 40 },
  ],
  missions: [
    { id: 'gibsons-parts', name: 'Boat parts to Gibsons', kind: 'Delivery', from: 'harbour', to: 'gibsons', cargo: 'boat parts', kg: 190, par: 16 * 60,
      brief: 'A boatyard in Gibsons is waiting for 190 kg of engine parts. That is a full load, so expect a longer take-off run and a slower climb. Follow the coast past West Vancouver and Bowen Island.',
      weather: { time: 9.2, cloud: .3, wind: 5, dir: 80, haze: 1.1 } },
  ],
  ships: [[3000, 23600, 1.2], [1500, 22500, 1.5], [4300, 24000, 1.0], [600, 24100, 1.35], [1700, 23500, 1.1], [13500, 22500, 1.5], [18900, 22000, 1.65]],
  credits: 'Elevation: Terrain Tiles (Mapzen), with data from Natural Resources Canada and USGS. Imagery: modified Copernicus Sentinel data 2022, 2024. Land cover: © ESA WorldCover 2021, CC BY 4.0. Buildings: Overture Maps, © OpenStreetMap contributors, ODbL. Streets, yards and docks: © OpenStreetMap contributors, ODbL.',
}];
