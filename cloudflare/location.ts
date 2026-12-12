export interface ResolvedLocation {
  name: string; lat: number; lng: number; approximate: boolean;
  feature_type?: string; house_number?: string; postcode?: string;
}
const zip = (value: string) => value.match(/\b(\d{5})(?:-\d{4})?\b/)?.[1] || '';
export function assessLocation(query: string, location: ResolvedLocation) {
  const postalOnly = /^\d{5}(?:-\d{4})?$/.test(query);
  const box = /\bP\.?\s*O\.?\s+Box\b/i.test(query);
  const house = postalOnly ? '' : query.match(/^(\d+[a-z]?(?:[-/]\d+)?)\s/i)?.[1] || '';
  const requestedZip = postalOnly ? zip(query) : query.match(/\b(\d{5})(?:-\d{4})?\s*(?:USA|United States)?$/i)?.[1] || '';
  const precise = ['house', 'building', 'amenity'].includes(location.feature_type || '') && Boolean(location.house_number);
  const reasons: string[] = [];
  if (box) reasons.push('A PO box does not establish your residential district.');
  if (house && !precise) reasons.push('The address resolved to an area or road, not a confirmed building.');
  if (house && location.house_number?.toLowerCase() !== house.toLowerCase()) reasons.push('The returned house number is missing or differs from the number entered.');
  if (requestedZip && zip(location.postcode || '') !== requestedZip) reasons.push('The returned ZIP is missing or differs from the ZIP entered.');
  const area = ['city', 'town', 'village', 'hamlet', 'municipality', 'county', 'state', 'postcode'].includes(location.feature_type || '');
  const place = query.replace(/\b\d{5}(?:-\d{4})?\s*(?:USA|United States)?$/i, '');
  const street = /\s(?:street|avenue|boulevard|highway|road|lane|drive|ave|blvd|hwy|rd|ln|dr|st)\b/i.test(place);
  if (!postalOnly && !house && !precise && !(area && !street && !/\d/.test(place))) reasons.push('This search did not resolve to a sufficiently specific place.');
  return { intent: box || house ? 'address' : postalOnly ? 'zip' : area ? 'area' : 'place', reasons, requiresConfirmation: reasons.length > 0 };
}
