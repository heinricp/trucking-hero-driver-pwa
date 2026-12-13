/**
 * Coordinate utility for parsing direct Latitude, Longitude input
 * and formatting coordinates for PostGIS geography.
 */

export interface Coordinates {
  latitude: number
  longitude: number
}

/**
 * Parses latitude and longitude from a direct "Latitude, Longitude" string.
 * Expects comma or whitespace separated values e.g. "-33.83692164, 18.73152508".
 * Validates range: Latitude [-90, 90], Longitude [-180, 180].
 */
export async function parseCoordinates(input: string): Promise<{ success: boolean; data?: Coordinates; error?: string }> {
  if (!input || typeof input !== 'string' || !input.trim()) {
    return { success: false, error: 'Coordinates are required.' }
  }

  const trimmed = input.trim()
  const parts = trimmed.includes(',') ? trimmed.split(',') : trimmed.split(/\s+/)

  if (parts.length === 2 && parts[0] !== undefined && parts[1] !== undefined) {
    const lat = parseFloat(parts[0].trim())
    const lng = parseFloat(parts[1].trim())

    if (!isNaN(lat) && !isNaN(lng)) {
      if (lat < -90 || lat > 90) {
        return { success: false, error: 'Latitude must be between -90 and 90 degrees.' }
      }
      if (lng < -180 || lng > 180) {
        return { success: false, error: 'Longitude must be between -180 and 180 degrees.' }
      }
      return { success: true, data: { latitude: lat, longitude: lng } }
    }
  }

  return {
    success: false,
    error: 'Invalid coordinate format. Expected format: Latitude, Longitude (e.g. -33.83692164, 18.73152508).'
  }
}

function isValidLatLon(lat: number, lng: number): boolean {
  return !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
}

/**
 * Converts latitude and longitude into PostGIS WKT POINT format: 'POINT(longitude latitude)'
 */
export function toWktPoint(latitude: number, longitude: number): string {
  return `POINT(${longitude} ${latitude})`
}

/**
 * Generates Google Maps URL from latitude and longitude or location details fallback.
 */
export function getGoogleMapsUrl(latitude?: number, longitude?: number): string {
  if (latitude !== undefined && longitude !== undefined) {
    return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
  }
  return 'https://www.google.com/maps'
}

/**
 * Generates a Google Maps URL for a location object (using coordinates or address fallback).
 */
export function getLocationMapUrl(location: Record<string, unknown> | null | undefined): string {
  const loc = location as {
    latitude?: number | null
    longitude?: number | null
    coordinates?: unknown
    name?: string
    address_line_1?: string
    city?: string
    country?: { name?: string }
  } | null | undefined

  const latLon =
    (loc?.latitude !== undefined &&
    loc?.longitude !== undefined &&
    loc?.latitude !== null &&
    loc?.longitude !== null
      ? { latitude: loc.latitude, longitude: loc.longitude }
      : null) || extractLatLon(loc?.coordinates)
  if (latLon) {
    return `https://www.google.com/maps/search/?api=1&query=${latLon.latitude},${latLon.longitude}`
  }
  const parts = [
    loc?.name,
    loc?.address_line_1,
    loc?.city,
    loc?.country?.name,
  ].filter(Boolean)
  if (parts.length > 0) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(', '))}`
  }
  return 'https://www.google.com/maps'
}

/**
 * Extracts latitude and longitude from PostGIS WKT point string, GeoJSON, Hex WKB, or coordinate object.
 */
export function extractLatLon(coordinates: unknown): Coordinates | null {
  if (!coordinates) return null

  // If already an object with latitude/longitude
  if (typeof coordinates === 'object' && coordinates !== null) {
    const coordsObj = coordinates as Record<string, unknown>
    if (typeof coordsObj.latitude === 'number' && typeof coordsObj.longitude === 'number') {
      return { latitude: coordsObj.latitude, longitude: coordsObj.longitude }
    }
    if (typeof coordsObj.lat === 'number' && typeof coordsObj.lng === 'number') {
      return { latitude: coordsObj.lat, longitude: coordsObj.lng }
    }
    if (Array.isArray(coordsObj.coordinates) && coordsObj.coordinates.length >= 2) {
      const lng = Number(coordsObj.coordinates[0])
      const lat = Number(coordsObj.coordinates[1])
      if (isValidLatLon(lat, lng)) {
        return { latitude: lat, longitude: lng }
      }
    }
    if (Array.isArray(coordinates) && coordinates.length >= 2) {
      const lng = Number(coordinates[0])
      const lat = Number(coordinates[1])
      if (isValidLatLon(lat, lng)) {
        return { latitude: lat, longitude: lng }
      }
    }
  }

  // If string
  if (typeof coordinates === 'string') {
    const str = coordinates.trim()

    // Try parsing JSON string
    if ((str.startsWith('{') && str.endsWith('}')) || (str.startsWith('[') && str.endsWith(']'))) {
      try {
        const parsed = JSON.parse(str)
        const res = extractLatLon(parsed)
        if (res) return res
      } catch {
        // Ignore JSON parse error
      }
    }

    // Match WKT POINT e.g. "POINT (18.7160411 -33.8400186)" or "POINT(18.7160411 -33.8400186)"
    const matchWkt = str.match(/(?:SRID=\d+;\s*)?POINT\s*\(\s*(-?\d+\.?\d*)\s+(-?\d+\.?\d*)\s*\)/i)
    if (matchWkt && matchWkt[1] && matchWkt[2]) {
      const lng = parseFloat(matchWkt[1])
      const lat = parseFloat(matchWkt[2])
      if (isValidLatLon(lat, lng)) {
        return { latitude: lat, longitude: lng }
      }
    }

    // Match lat,lng string
    const matchLatLon = str.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/)
    if (matchLatLon && matchLatLon[1] && matchLatLon[2]) {
      const lat = parseFloat(matchLatLon[1])
      const lng = parseFloat(matchLatLon[2])
      if (isValidLatLon(lat, lng)) {
        return { latitude: lat, longitude: lng }
      }
    }

    // Check if Hex WKB (starts with 01010000 or similar hex string)
    if (/^[0-9a-fA-F]{16,}$/.test(str)) {
      try {
        const endianByte = str.substring(0, 2)
        const isLittle = endianByte === '01'
        const isBig = endianByte === '00'

        if (isLittle || isBig) {
          let offset = 10
          const flagsByteHex = isLittle ? str.substring(8, 10) : str.substring(2, 4)
          const flagsByte = parseInt(flagsByteHex, 16)
          const hasSrid = (flagsByte & 0x20) !== 0

          if (hasSrid) {
            offset += 8
          }

          if (str.length >= offset + 32) {
            const lngHex = str.substring(offset, offset + 16)
            const latHex = str.substring(offset + 16, offset + 32)

            const parseHexDouble = (hex: string, little: boolean) => {
              if (hex.length !== 16) return NaN
              const bytes = new Uint8Array(8)
              for (let i = 0; i < 8; i++) {
                bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16)
              }
              const view = new DataView(bytes.buffer)
              return view.getFloat64(0, little)
            }

            const lng = parseHexDouble(lngHex, isLittle)
            const lat = parseHexDouble(latHex, isLittle)
            if (isValidLatLon(lat, lng)) {
              return { latitude: lat, longitude: lng }
            }
          }
        }
      } catch {
        // Ignore hex parse error
      }
    }
  }

  return null
}
