export function validGeometry(value) {
  if (!value || !['Polygon', 'MultiPolygon'].includes(value.type) || !Array.isArray(value.coordinates)) return false;
  const polygons = value.type === 'Polygon' ? [value.coordinates] : value.coordinates;
  return polygons.length > 0 && polygons.every(poly => Array.isArray(poly) && poly.length > 0 && poly.every(ring => {
    if (!Array.isArray(ring) || ring.length < 4 || !ring.every(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)) return false;
    if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) return false;
    return Math.abs(ring.reduce((area, point, i) => i ? area + ring[i - 1][0] * point[1] - point[0] * ring[i - 1][1] : area, 0)) > 1e-12;
  }));
}
function insideRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    const cross = (x - a) * (d - b) - (y - b) * (c - a);
    if (Math.abs(cross) < 1e-10 && x >= Math.min(a, c) && x <= Math.max(a, c) && y >= Math.min(b, d) && y <= Math.max(b, d)) return true;
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}
export function containsPoint(geometry, lng, lat) {
  if (!validGeometry(geometry) || !Number.isFinite(lng) || !Number.isFinite(lat)) return false;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some(poly => insideRing([lng, lat], poly[0]) && !poly.slice(1).some(hole => insideRing([lng, lat], hole)));
}
