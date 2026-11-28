// The demo's cities: 24 large US cities by plain name, at their city-centre coordinates and in their time zones. Each
// has a weather station at its centre and, on the made-up exchange, a daily high, a daily low and a rain market. PURE.

export interface City {
  /** a plain-name slug, used in the URL (?city=denver) */
  id: string
  name: string
  lat: number
  lon: number
  /** IANA time zone: the city's "today" runs from its local midnight */
  tz: string
}

export const CITIES: readonly City[] = [
  { id: "seattle", name: "Seattle", lat: 47.6062, lon: -122.3321, tz: "America/Los_Angeles" },
  { id: "san-francisco", name: "San Francisco", lat: 37.7749, lon: -122.4194, tz: "America/Los_Angeles" },
  { id: "los-angeles", name: "Los Angeles", lat: 34.0522, lon: -118.2437, tz: "America/Los_Angeles" },
  { id: "san-diego", name: "San Diego", lat: 32.7157, lon: -117.1611, tz: "America/Los_Angeles" },
  { id: "las-vegas", name: "Las Vegas", lat: 36.1699, lon: -115.1398, tz: "America/Los_Angeles" },
  { id: "phoenix", name: "Phoenix", lat: 33.4484, lon: -112.074, tz: "America/Phoenix" },
  { id: "salt-lake-city", name: "Salt Lake City", lat: 40.7608, lon: -111.891, tz: "America/Denver" },
  { id: "denver", name: "Denver", lat: 39.7392, lon: -104.9903, tz: "America/Denver" },
  { id: "san-antonio", name: "San Antonio", lat: 29.4241, lon: -98.4936, tz: "America/Chicago" },
  { id: "dallas", name: "Dallas", lat: 32.7767, lon: -96.797, tz: "America/Chicago" },
  { id: "houston", name: "Houston", lat: 29.7604, lon: -95.3698, tz: "America/Chicago" },
  { id: "kansas-city", name: "Kansas City", lat: 39.0997, lon: -94.5786, tz: "America/Chicago" },
  { id: "minneapolis", name: "Minneapolis", lat: 44.9778, lon: -93.265, tz: "America/Chicago" },
  { id: "new-orleans", name: "New Orleans", lat: 29.9511, lon: -90.0715, tz: "America/Chicago" },
  { id: "chicago", name: "Chicago", lat: 41.8781, lon: -87.6298, tz: "America/Chicago" },
  { id: "nashville", name: "Nashville", lat: 36.1627, lon: -86.7816, tz: "America/Chicago" },
  { id: "atlanta", name: "Atlanta", lat: 33.749, lon: -84.388, tz: "America/New_York" },
  { id: "detroit", name: "Detroit", lat: 42.3314, lon: -83.0458, tz: "America/Detroit" },
  { id: "tampa", name: "Tampa", lat: 27.9506, lon: -82.4572, tz: "America/New_York" },
  { id: "miami", name: "Miami", lat: 25.7617, lon: -80.1918, tz: "America/New_York" },
  { id: "washington", name: "Washington", lat: 38.9072, lon: -77.0369, tz: "America/New_York" },
  { id: "philadelphia", name: "Philadelphia", lat: 39.9526, lon: -75.1652, tz: "America/New_York" },
  { id: "new-york", name: "New York", lat: 40.7128, lon: -74.006, tz: "America/New_York" },
  { id: "boston", name: "Boston", lat: 42.3601, lon: -71.0589, tz: "America/New_York" },
]

const BY_ID = new Map(CITIES.map((c) => [c.id, c]))

export const cityById = (id: string): City | null => BY_ID.get(id) ?? null
