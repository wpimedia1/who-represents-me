import { mkdir, writeFile } from "node:fs/promises";

// Versioned Census layers: BAS 2026, 119th Congress / 2024 state districts.
const root =
  "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Legislative/MapServer";
const locations = [
  { id: "detroit", name: "Detroit, MI", lat: 42.3314, lng: -83.0458 },
  { id: "lansing", name: "Lansing, MI", lat: 42.7325, lng: -84.5555 },
  { id: "ann-arbor", name: "Ann Arbor, MI", lat: 42.2808, lng: -83.743 },
];
// A mutable Census service cannot be used to silently replace the dated sample.
for (const [layer, name] of [[4, "119th Congressional Districts"], [5, "2024 State Legislative Districts - Upper"], [6, "2024 State Legislative Districts - Lower"]]) {
  const metadata = await (await fetch(`${root}/${layer}?f=json`, { signal: AbortSignal.timeout(15000) })).json();
  if (metadata.name !== name) throw new Error("Historical Census layers changed. Preserve the checked-in sample until its data and labels are reviewed together.");
}
await mkdir(new URL("../public/data/", import.meta.url), { recursive: true });
for (const location of locations) {
  location.districts = {};
  for (const [chamber, layer] of [
    ["senate", 5],
    ["house", 6],
    ["congress", 4],
  ]) {
    const params = new URLSearchParams({
      f: "geojson",
      geometry: `${location.lng},${location.lat}`,
      geometryType: "esriGeometryPoint",
      inSR: "4326",
      spatialRel: "esriSpatialRelIntersects",
      outFields: "*",
      outSR: "4326",
      returnGeometry: "true",
      maxAllowableOffset: "0.0001",
    });
    const response = await fetch(`${root}/${layer}/query?${params}`, {
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`Census status ${response.status}`);
    const data = await response.json();
    if (data.error || !data.features?.length || !data.features[0].geometry)
      throw new Error("Missing Census geometry");
    location.districts[chamber] = data;
    console.log(`${location.name}: ${data.features[0].properties.NAME}`);
  }
}
await writeFile(
  new URL("../public/data/districts.json", import.meta.url),
  JSON.stringify({
    source: root,
    vintage: "BAS 2026: 119th Congress / 2024 state districts",
    retrieved: new Date().toISOString().slice(0, 10),
    locations,
  }),
);
