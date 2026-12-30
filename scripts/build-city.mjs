/**
 * Turns OpenStreetMap streets and water around Bhiwandi into one small file. src/forms/city.ts reads it.
 * Road filter follows "RoadStrict" from anvaka/city-roads (MIT).
 * Data © OpenStreetMap contributors, ODbL.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fillMask, insideDistance, isolines, polylineLength, simplifyIndices } from './lib/geometry.mjs';
import { NumberWriter, nearestFirst } from './lib/packing.mjs';
import { joinEnds, networkDistance } from './lib/streets.mjs';
import { joinRings, ribbon, ringArea, triangulate } from './lib/water.mjs';

/** "NK2". */
const MAGIC = 0x324b4e;
/** Every drawing on the site has this many lines. The streets are cut into as many pieces when they are read. */
const SEGMENTS = 32768;
const CENTRE = { lat: 19.2967, lon: 73.0631 };
const METRES_PER_LAT = 110600;
const METRES_PER_LON = 111320 * Math.cos((CENTRE.lat * Math.PI) / 180);
/** Positions are kept to 2 m, a fraction of a pixel on the largest screen. */
const UNITS_PER_METRE = 0.5;
/** Metres that a street may lose of its bends. */
const STREET_TOLERANCE = 2;
/** Fine enough for the lights that travel along the streets at night. */
const REACH_STEPS = 255;
const LIMIT = 8190;
const BOX = '19.235,72.985,19.345,73.125';
const WIDE = '19.20,72.95,19.38,73.16';
const ROAD = /^(((motorway|trunk|primary|secondary|tertiary)(_link)?)|unclassified|residential|living_street|pedestrian|service|track)$/;
const WATER_CELL = 9;
/** Distances from the shore, in cells, of the lines engravers drew along it. */
const SHORE_LINES = [0.5, 3.2, 7, 12, 18.5];

const QUERIES = {
  roads: `[out:json][timeout:180];(way["highway"](${BOX}););out geom tags;`,
  water: `[out:json][timeout:180];(way["natural"="water"](${WIDE});relation["natural"="water"](${WIDE});way["waterway"](${WIDE}););out geom tags;`,
};

async function load(name) {
  const file = `data/raw/${name}.json`;
  if (!existsSync(file)) {
    mkdirSync('data/raw', { recursive: true });
    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'User-Agent': 'city-map-build/1.0' },
      body: new URLSearchParams({ data: QUERIES[name] }),
    });
    if (!response.ok) throw new Error(`Overpass answered ${response.status} for ${name}`);
    const text = await response.text();
    const { remark, elements = [] } = JSON.parse(text);
    // Overpass answers 200 with part of the data when it runs out of time or memory, and says so only here.
    if (remark || !elements.length) throw new Error(`Overpass sent an incomplete answer for ${name}: ${remark ?? 'no elements'}`);
    writeFileSync(file, text);
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

const project = ({ lat, lon }) => [(lon - CENTRE.lon) * METRES_PER_LON, (lat - CENTRE.lat) * METRES_PER_LAT];
const inside = ([x, y]) => Math.abs(x) < LIMIT && Math.abs(y) < LIMIT;

/** Rounds positions to the grid and drops points that land on the one before. */
const toGrid = (points) =>
  points
    .map(([x, y, ...rest]) => [Math.round(x * UNITS_PER_METRE), Math.round(y * UNITS_PER_METRE), ...rest])
    .filter(([x, y], i, all) => i === 0 || x !== all[i - 1][0] || y !== all[i - 1][1]);

const roadClass = (highway) =>
  /^(motorway|trunk)$/.test(highway) ? 3 : /^(primary|secondary)$/.test(highway) ? 2 : /tertiary|_link/.test(highway) ? 1 : 0;

/** Points are [x, y, reach]. Reach is how far a point is from the middle of town along the streets. */
function buildStreets(raw) {
  const ways = raw.elements
    .filter((e) => e.geometry && ROAD.test(e.tags?.highway ?? '') && e.tags.area !== 'yes')
    .map((e) => ({ points: e.geometry.map(project).filter(inside), kind: roadClass(e.tags.highway) }))
    .filter((way) => way.points.length > 1);
  const distances = networkDistance(ways.map((way) => way.points));
  const furthest = distances.flat().reduce((most, d) => Math.max(most, d), 0);
  const measured = ways.map((way, w) => ({
    kind: way.kind,
    points: way.points.map((point, i) => [...point, Math.round((distances[w][i] / furthest) * REACH_STEPS)]),
  }));
  const streets = [0, 1, 2, 3]
    .flatMap((kind) => joinEnds(measured.filter((way) => way.kind === kind).map((way) => way.points)).map((points) => ({ kind, points })))
    .map(({ kind, points }) => ({ kind, points: toGrid(simplifyIndices(points, STREET_TOLERANCE).map((i) => points[i])) }))
    .filter(({ points }) => points.length > 1);
  return { streets: nearestFirst(streets), ways: ways.length, km: ways.reduce((sum, way) => sum + polylineLength(way.points), 0) / 1000 };
}

function buildWater(raw) {
  const rings = [];
  for (const e of raw.elements) {
    if (e.tags?.natural === 'water') {
      if (e.geometry) rings.push(e.geometry.map(project));
      else rings.push(...joinRings((e.members ?? []).filter((m) => m.role !== 'inner' && m.geometry).map((m) => m.geometry.map(project))));
    } else if (e.tags?.waterway === 'river' && e.geometry) {
      rings.push(ribbon(e.geometry.map(project), 17));
    }
  }
  const kept = rings.filter((r) => ringArea(r) > 2500 && r.some(inside));

  // One mask for all water: overlaps merge, and its distance field gives the lines along the shore.
  const size = Math.ceil((LIMIT * 2) / WATER_CELL);
  const toCell = ([x, y]) => [(x + LIMIT) / WATER_CELL, (y + LIMIT) / WATER_CELL];
  const toMetres = ([x, y]) => [x * WATER_CELL - LIMIT, y * WATER_CELL - LIMIT];
  const mask = new Uint8Array(size * size);
  for (const ring of kept) fillMask([ring.map(toCell)], size, size, mask);
  const contours = (field, level) => isolines(field, size, size, level).map((line) => simplifyIndices(line, 0.45).map((i) => toMetres(line[i])));
  const field = insideDistance(mask, size, size);
  const shore = SHORE_LINES.flatMap((level, depth) =>
    contours(field, level).map((points) => ({ depth, points: toGrid(points) })).filter(({ points }) => points.length > 5),
  );
  // Water runs off the edge of the map. With a rim of land its outline closes along that edge, not straight across.
  const rimmed = mask.map((wet, i) => (i % size === 0 || i % size === size - 1 || i < size || i >= size * (size - 1) ? 0 : wet));
  const outlines = contours(insideDistance(rimmed, size, size), 0.5)
    .map((line) => line.slice(0, -1))
    .filter((ring) => ring.length > 3 && ringArea(ring) > 2500);
  const { points, triangles } = triangulate(outlines);
  return { points: toGridWithoutLoss(points), triangles, shore: nearestFirst(shore) };
}

/** Triangles count on every point being there, even where two land on the same spot. */
const toGridWithoutLoss = (points) => points.map(([x, y]) => [Math.round(x * UNITS_PER_METRE), Math.round(y * UNITS_PER_METRE)]);

/** Lines in the order of a file: how many points each has together with a small number about it, then all points. */
function writeLines(writer, lines, noteOf, room) {
  const points = lines.flatMap((line) => line.points);
  writer.list(lines.map((line) => line.points.length * room + noteOf(line)));
  writer.track(points.map((p) => p[0])).track(points.map((p) => p[1]));
  return points;
}

const [{ streets, ways, km }, water] = [buildStreets(await load('roads')), buildWater(await load('water'))];
const pieces = streets.reduce((sum, { points }) => sum + points.length - 1, 0);
if (pieces > SEGMENTS) throw new Error(`${pieces} straight pieces of street do not fit in ${SEGMENTS}: raise STREET_TOLERANCE`);

const writer = new NumberWriter().list([MAGIC]);
writer.track(writeLines(writer, streets, (street) => street.kind, 4).map((p) => p[2]));
writer.track(water.points.map((p) => p[0])).track(water.points.map((p) => p[1])).track(water.triangles);
writeLines(writer, water.shore, (line) => line.depth, 8);

const binary = writer.bytes();
const packed = gzipSync(binary, { level: 9 });
mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/city.bin', packed);
const stamp = JSON.parse(readFileSync('data/raw/roads.json', 'utf8')).osm3s?.timestamp_osm_base ?? null;
const meta = { ways, km: Math.round(km), osmDate: stamp?.slice(0, 10) ?? null, unitsPerMetre: UNITS_PER_METRE, centre: CENTRE };
writeFileSync('src/data/city-meta.json', `${JSON.stringify(meta, null, 2)}\n`);
console.log(meta, `${streets.length} streets in ${pieces} straight pieces`, `water: ${water.points.length} points, ${water.triangles.length / 3} triangles, ${water.shore.length} shore lines`);
console.log(`city.bin ${(packed.length / 1024).toFixed(0)} KB, unpacked ${(binary.length / 1024).toFixed(0)} KB`);
