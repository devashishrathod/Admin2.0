/* -------------------------------------------------------------------------
 * Google Maps / Places in the browser — the same calls the vendor panel
 * uses for an outlet's location (VenderPanel src/features/outlets/setup/
 * services/googleMapsService.js): load the Maps JS script once, text-search
 * places, then read one place's details.
 *
 * Needs VITE_GOOGLE_MAPS_API_KEY in the admin's .env (a browser key with
 * the Maps JavaScript + Places APIs, allowed for the admin's domains).
 * Without it every call rejects with GOOGLE_MAPS_KEY_MISSING and the
 * address form is filled by hand.
 * ---------------------------------------------------------------------- */

const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

let loading = null;

export const hasGoogleMapsKey = () => Boolean(API_KEY);

export function loadGoogleMaps() {
  if (window.google?.maps?.places) return Promise.resolve(window.google);
  if (loading) return loading;
  if (!API_KEY) {
    const err = new Error("Google search isn't set up for the admin panel (VITE_GOOGLE_MAPS_API_KEY is missing).");
    err.code = "GOOGLE_MAPS_KEY_MISSING";
    return Promise.reject(err);
  }
  loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(API_KEY)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("Google Maps couldn't load. Check the connection and try again."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

const latLng = (location) => ({
  lat: typeof location?.lat === "function" ? location.lat() : location?.lat ?? null,
  lng: typeof location?.lng === "function" ? location.lng() : location?.lng ?? null,
});

const placesService = (google) => new google.maps.places.PlacesService(document.createElement("div"));

/** Text search ("Toni & Guy Ahmedabad") → [{ placeId, name, address, lat, lng, types }]. */
export async function searchPlaces(query) {
  const google = await loadGoogleMaps();
  return new Promise((resolve, reject) => {
    placesService(google).textSearch({ query: query.trim() }, (results, status) => {
      const S = google.maps.places.PlacesServiceStatus;
      if (status === S.ZERO_RESULTS) return resolve([]);
      if (status !== S.OK || !results) return reject(new Error(`Google search failed (${status}).`));
      resolve(
        results.map((p, i) => ({
          placeId: p.place_id || "",
          key: p.place_id || `place-${i}`,
          name: p.name || "",
          address: p.formatted_address || "",
          ...latLng(p.geometry?.location),
          types: p.types || [],
        }))
      );
    });
  });
}

/** One place's details — address parts for the form, the rest for the map card. */
export async function getPlaceDetails(placeId) {
  const google = await loadGoogleMaps();
  return new Promise((resolve, reject) => {
    placesService(google).getDetails(
      {
        placeId,
        fields: [
          "name",
          "formatted_address",
          "geometry",
          "address_components",
          "photos",
          "rating",
          "user_ratings_total",
          "opening_hours",
          "formatted_phone_number",
          "website",
          "url",
          "business_status",
          "types",
        ],
      },
      (p, status) => {
        if (status !== google.maps.places.PlacesServiceStatus.OK || !p) return reject(new Error(`Couldn't read this place (${status}).`));
        resolve({
          placeId,
          name: p.name || "",
          address: p.formatted_address || "",
          ...latLng(p.geometry?.location),
          addressComponents: p.address_components || [],
          photos: p.photos || [],
          rating: p.rating ?? null,
          userRatingsTotal: p.user_ratings_total ?? null,
          openingHours: p.opening_hours || null,
          phone: p.formatted_phone_number || "",
          website: p.website || "",
          googleMapsUrl: p.url || "",
          businessStatus: p.business_status || "",
          types: p.types || [],
        });
      }
    );
  });
}

/* ---- A place → address parts (vendor locationApi / outletHelpers) ---- */

const component = (comps, type) => comps.find((c) => c.types?.includes(type))?.long_name || "";

/**
 * { addressLine1, addressLine2, city, state, zipcode, lat, lng } from a
 * place's details. Line 1 / 2 come from the formatted address (Google's
 * components alone give only the street number): line 1 is everything
 * before the sublocality / city / state + PIN / country, line 2 the
 * sublocality; a business name not already in it goes in front.
 */
export function addressFromPlace(place) {
  const comps = place?.addressComponents || [];
  const city =
    component(comps, "locality") ||
    component(comps, "postal_town") ||
    component(comps, "administrative_area_level_3") ||
    component(comps, "administrative_area_level_2") ||
    component(comps, "sublocality_level_1");
  const district = component(comps, "administrative_area_level_2");
  const state = component(comps, "administrative_area_level_1");
  const country = component(comps, "country");
  const zipcode = component(comps, "postal_code") || place?.address?.match(/\b\d{6}\b/)?.[0] || "";

  const pieces = String(place?.address ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const tail = [city, district, state, country].filter(Boolean).map((s) => s.toLowerCase());
  while (pieces.length > 1) {
    const last = pieces[pieces.length - 1].toLowerCase();
    const isTail = tail.some((t) => last === t || last.startsWith(`${t} `)) || (zipcode && last.includes(zipcode));
    if (!isTail) break;
    pieces.pop();
  }
  const sublocality = component(comps, "sublocality_level_1") || component(comps, "sublocality") || component(comps, "neighborhood");
  const addressLine2 = pieces.length > 1 ? pieces.pop() : sublocality;
  let addressLine1 = pieces.join(", ");
  const name = place?.name?.trim();
  if (name && !/^\d+$/.test(name) && !addressLine1.toLowerCase().includes(name.toLowerCase())) {
    addressLine1 = addressLine1 ? `${name}, ${addressLine1}` : name;
  }
  return { addressLine1, addressLine2: addressLine2 === addressLine1 ? "" : addressLine2, city, state, zipcode, lat: place?.lat, lng: place?.lng };
}

// A bare city / state result never carries a PIN — flag it in the list.
const BROAD = ["locality", "sublocality", "sublocality_level_1", "administrative_area_level_1", "administrative_area_level_2", "administrative_area_level_3", "postal_town", "country"];
const PRECISE = ["street_address", "premise", "subpremise", "route", "establishment", "point_of_interest"];
export const isBroadArea = (place) => {
  const types = place?.types || [];
  return !types.some((t) => PRECISE.includes(t)) && types.some((t) => BROAD.includes(t));
};
