/* What the app is built from and whose data it shows. Something new goes here and in public/licenses.txt. */
import { legal } from './Legal';

type Row = [name: string, link: string, licence: string, what: string];

const DATA: Row[] = [
  [
    'OpenStreetMap',
    'https://www.openstreetmap.org/copyright',
    'ODbL',
    'The map, place search, heights of peaks and Czech regions. © OpenStreetMap contributors.',
  ],
  ['OpenFreeMap', 'https://openfreemap.org', 'free to use', 'Sends the map.'],
  ['OpenMapTiles', 'https://openmaptiles.org', 'CC BY 4.0', 'How the map’s data is arranged. © OpenMapTiles.'],
  ['Photon by komoot', 'https://photon.komoot.io', 'Apache 2.0', 'Searches OpenStreetMap for places.'],
  [
    'Overture Maps',
    'https://overturemaps.org',
    'ODbL',
    'Where the Czech regions were taken from. Their borders are made simpler here.',
  ],
  ['Natural Earth', 'https://www.naturalearthdata.com', 'public domain', 'The shapes of the countries.'],
  ['GeoNames', 'https://www.geonames.org', 'CC BY 4.0', 'Cities in the search. Only a part of the data is used.'],
  [
    'Terrain Tiles',
    'https://registry.opendata.aws/terrain-tiles/',
    'several',
    'The hills on the map, by Mapzen on AWS, from the public height data of many countries.',
  ],
  ['Open-Meteo', 'https://open-meteo.com', 'CC BY 4.0', 'The weather, summed up over days and years, and rounded.'],
  ['Nager.Date', 'https://date.nager.at', 'free to use', 'Public holidays.'],
];
const PAGE: Row[] = [
  ['React', 'https://react.dev', 'MIT', 'Draws the pages.'],
  ['MapLibre GL JS', 'https://maplibre.org', 'BSD 3-Clause', 'Draws the map.'],
  ['D3', 'https://d3js.org', 'ISC', 'Turns the globe on the first page and helps with shapes.'],
  ['TopoJSON', 'https://github.com/topojson/topojson-client', 'ISC', 'Reads the shapes of the countries.'],
  ['Figtree', 'https://github.com/erikdkennedy/figtree', 'OFL 1.1', 'The font.'],
  ['Lucide', 'https://lucide.dev', 'ISC', 'The icons. Some come from Feather (MIT).'],
];
const SERVER: Row[] = [
  ['FastAPI', 'https://fastapi.tiangolo.com', 'MIT', 'Answers the page.'],
  ['Uvicorn', 'https://uvicorn.dev', 'BSD 3-Clause', 'Runs the server.'],
  ['HTTPX', 'https://www.python-httpx.org', 'BSD 3-Clause', 'Talks to the database.'],
  ['MCP Python SDK', 'https://github.com/modelcontextprotocol/python-sdk', 'MIT', 'Connects Claude.'],
];

const list = (rows: Row[]) => (
  <ul>
    {rows.map(([name, link, licence, what]) => (
      <li key={name}>
        <a href={link} target="_blank" rel="noreferrer">
          {name}
        </a>{' '}
        ({licence}). {what}
      </li>
    ))}
  </ul>
);

export const sourcesPage = () =>
  legal(
    'Sources',
    'Travel is built on free maps, data and code made by other people. Thank you to all of them.',
    [
      ['Maps and data', list(DATA)],
      ['The page', list(PAGE)],
      ['The server', list(SERVER)],
      [
        'This app’s own code',
        <p>
          Free to reuse under the MIT licence. It is on{' '}
          <a href="https://github.com/OndrejKutil/travel_tracker" target="_blank" rel="noreferrer">
            GitHub
          </a>
          .
        </p>,
      ],
    ],
    <a href="/licenses.txt" target="_blank">
      Full licences and credits
    </a>,
  );
