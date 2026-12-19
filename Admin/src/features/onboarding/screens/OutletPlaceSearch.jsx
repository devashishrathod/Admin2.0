import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Globe, Loader2, MapPin, Navigation, Phone, Search, Share2, Star, X } from "lucide-react";
import { getPlaceDetails, hasGoogleMapsKey, isBroadArea, loadGoogleMaps, searchPlaces } from "../services/googleMaps";

/* -------------------------------------------------------------------------
 * "Find the outlet on Google Maps" — the vendor panel's outlet location
 * search (VenderPanel OutletLocationSearch.jsx + modals/MapModal.jsx):
 * search by name and city, pick a result, then check it on the map.
 * `onPick(details)` gets the place's details; the address form fills
 * itself from them (services/googleMaps.js addressFromPlace).
 * ---------------------------------------------------------------------- */

export default function OutletPlaceSearch({ selectedPlace, onPick, onClear }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState("");
  const [showMap, setShowMap] = useState(false);
  const keyMissing = !hasGoogleMapsKey();

  // Start loading the script now, so the first search is quick.
  useEffect(() => {
    if (!keyMissing) loadGoogleMaps().catch(() => {});
  }, [keyMissing]);

  const runSearch = async () => {
    const q = query.trim();
    if (!q || searching) return;
    setSearching(true);
    setHasSearched(true);
    setError("");
    try {
      setResults(await searchPlaces(q));
    } catch (err) {
      setResults([]);
      setError(err.message);
    } finally {
      setSearching(false);
    }
  };

  const pick = async (place) => {
    if (!place.placeId) return setError("This result has no Google place ID. Pick another one.");
    setDetailsLoading(true);
    setError("");
    try {
      const details = await getPlaceDetails(place.placeId);
      onPick({ ...place, ...details, name: details.name || place.name, address: details.address || place.address });
      setResults([]);
      setQuery("");
      setHasSearched(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setDetailsLoading(false);
    }
  };

  if (keyMissing) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2.5 text-[12.5px] text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200">
        <AlertTriangle size={14} className="mt-px shrink-0" aria-hidden="true" />
        Google search isn't set up for the admin panel yet (VITE_GOOGLE_MAPS_API_KEY is missing) — fill the address below by hand.
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <h3 className="m-0 text-[14px] font-semibold text-neutral-900 dark:text-neutral-100">Find the outlet on Google Maps</h3>
      <p className="m-0 mb-3 mt-0.5 text-[12px] text-neutral-500 dark:text-neutral-400">Search the outlet's name and city, then pick it from the results.</p>

      <div className="mb-3 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-emerald-700/60 dark:text-emerald-300/60" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                runSearch();
              }
            }}
            placeholder="eg : Toni & Guy Ahmedabad"
            className="h-10 w-full rounded-lg bg-emerald-50 pl-9 pr-3 text-[14px] text-neutral-800 outline-none ring-1 ring-inset ring-emerald-600/10 placeholder:text-neutral-400 focus:ring-2 focus:ring-emerald-600/40 dark:bg-emerald-500/10 dark:text-neutral-100"
          />
        </div>
        <button
          type="button"
          onClick={runSearch}
          disabled={searching || !query.trim()}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-5 text-[13.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-400 dark:disabled:bg-neutral-800"
        >
          {searching && <Loader2 size={14} className="animate-spin" />}
          {searching ? "Searching…" : "Search"}
        </button>
      </div>

      {results.length > 0 && (
        <div className="mb-3 max-h-64 divide-y divide-neutral-100 overflow-y-auto rounded-xl bg-white ring-1 ring-inset ring-neutral-200 dark:divide-neutral-800 dark:bg-neutral-900 dark:ring-neutral-800">
          {results.map((place) => (
            <button
              type="button"
              key={place.key}
              onClick={() => pick(place)}
              disabled={detailsLoading}
              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-neutral-50 disabled:opacity-60 dark:hover:bg-neutral-800/60"
            >
              <MapPin size={16} className="mt-0.5 shrink-0 text-neutral-400" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold text-neutral-800 dark:text-neutral-100">{place.name || "Unnamed place"}</span>
                <span className="mt-0.5 block text-[12px] text-neutral-500 dark:text-neutral-400">{place.address || "Address unavailable"}</span>
                {isBroadArea(place) && (
                  <span className="mt-1 block text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    ⚠ Broad area — likely missing a full address / PIN code. Add a street or landmark to the search.
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}

      {detailsLoading && (
        <p className="m-0 mb-3 flex items-center gap-1.5 text-[12px] text-neutral-500">
          <Loader2 size={13} className="animate-spin" /> Fetching place details…
        </p>
      )}
      {error && <p className="m-0 mb-3 text-[12px] font-medium text-red-600 dark:text-red-400">{error}</p>}
      {hasSearched && !searching && !error && results.length === 0 && (
        <p className="m-0 mb-3 text-[12px] text-neutral-400">No matches found. Try a different search term.</p>
      )}

      {selectedPlace ? (
        <div className="rounded-xl bg-emerald-50/60 p-4 ring-1 ring-inset ring-emerald-600/15 dark:bg-emerald-400/5 dark:ring-emerald-400/20">
          <p className="m-0 mb-1 text-[12px] font-semibold text-neutral-500 dark:text-neutral-400">Selected outlet location</p>
          <p className="m-0 text-[14px] font-bold text-neutral-900 dark:text-neutral-100">{selectedPlace.name}</p>
          <p className="m-0 mt-0.5 text-[13px] text-neutral-600 dark:text-neutral-300">{selectedPlace.address}</p>
          <p className="m-0 mt-2 text-[12px] text-neutral-400">
            Lat: {selectedPlace.lat} · Lng: {selectedPlace.lng}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setShowMap(true)}
              disabled={typeof selectedPlace.lat !== "number" || typeof selectedPlace.lng !== "number"}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 text-[13.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
            >
              <MapPin size={15} /> Show on Google Map
            </button>
            <button
              type="button"
              onClick={onClear}
              className="h-10 rounded-lg px-4 text-[13.5px] font-medium text-neutral-600 transition-colors hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Clear
            </button>
          </div>
        </div>
      ) : (
        <p className="m-0 text-center text-[12px] text-neutral-400">Search above and select the outlet to pin its location.</p>
      )}

      {showMap && selectedPlace && <PlaceMapModal place={selectedPlace} onClose={() => setShowMap(false)} />}
    </div>
  );
}

/* ---- The map popup (vendor modals/MapModal.jsx) -------------------- */

const TABS = ["Overview", "Photos", "Hours"];
const STATUS = {
  OPERATIONAL: { text: "Open", cls: "text-emerald-600" },
  CLOSED_TEMPORARILY: { text: "Temporarily closed", cls: "text-amber-600" },
  CLOSED_PERMANENTLY: { text: "Permanently closed", cls: "text-rose-600" },
};

function ActionButton({ icon: Icon, label, onClick, primary, disabled }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex flex-1 flex-col items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-40">
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
          primary ? "bg-emerald-700 text-white hover:bg-emerald-800" : "bg-sky-50 text-sky-900 hover:bg-sky-100 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/20"
        }`}
      >
        <Icon size={18} />
      </span>
      <span className="text-center text-[12px] leading-tight text-neutral-700 dark:text-neutral-300">{label}</span>
    </button>
  );
}

function PlaceMapModal({ place, onClose }) {
  const { name, address, lat, lng, placeId, photos = [], rating, userRatingsTotal, openingHours, phone, website, googleMapsUrl, businessStatus } = place;
  const [tab, setTab] = useState("Overview");
  const [activePhoto, setActivePhoto] = useState(0);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const photoUrls = useMemo(
    () => (Array.isArray(photos) ? photos.map((p) => (typeof p?.getUrl === "function" ? p.getUrl({ maxWidth: 1200, maxHeight: 800 }) : p?.url || null)).filter(Boolean) : []),
    [photos]
  );
  const mapsUrl = googleMapsUrl || (placeId ? `https://www.google.com/maps/place/?q=place_id:${placeId}` : `https://www.google.com/maps?q=${lat},${lng}`);
  const status = STATUS[businessStatus];
  const facts = openingHours?.weekday_text?.length
    ? `Open ${openingHours.weekday_text.length} days a week. ${openingHours.weekday_text[0]}`
    : address
      ? `Located at ${address}.`
      : "No additional details available.";
  const go = (i) => photoUrls.length && setActivePhoto((i + photoUrls.length) % photoUrls.length);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: name || "Place", text: address || "", url: mapsUrl });
      else await navigator.clipboard?.writeText(mapsUrl);
    } catch {
      // cancelled
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="relative h-[85vh] w-full max-w-6xl overflow-hidden rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Outlet location on the map">
        <iframe
          title="Outlet location"
          src={`https://maps.google.com/maps?q=${lat},${lng}&z=16&output=embed`}
          className="absolute inset-0 h-full w-full"
          style={{ border: 0 }}
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white text-neutral-700 shadow-lg hover:bg-neutral-50 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
        >
          <X size={18} />
        </button>

        <div className="absolute bottom-4 left-4 top-4 z-10 w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-white shadow-2xl dark:bg-neutral-900">
          <div className="relative">
            {photoUrls[activePhoto] ? (
              <img src={photoUrls[activePhoto]} alt={name || "Place"} className="h-44 w-full rounded-t-2xl object-cover" />
            ) : (
              <div className="flex h-44 w-full items-center justify-center rounded-t-2xl bg-neutral-100 text-[13px] text-neutral-400 dark:bg-neutral-800">No photo available</div>
            )}
            {photoUrls.length > 1 && (
              <>
                <button type="button" onClick={() => go(activePhoto - 1)} aria-label="Previous photo" className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-700 shadow hover:bg-white">
                  ‹
                </button>
                <button type="button" onClick={() => go(activePhoto + 1)} aria-label="Next photo" className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-700 shadow hover:bg-white">
                  ›
                </button>
                <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
                  {activePhoto + 1} / {photoUrls.length}
                </span>
              </>
            )}
          </div>

          <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
            <div className="min-w-0">
              <h2 className="m-0 text-[18px] font-semibold leading-tight text-neutral-900 dark:text-neutral-100">{name || "Place"}</h2>
              <p className="m-0 mt-1 text-[13px] text-neutral-500 dark:text-neutral-400">{address || "Address unavailable"}</p>
            </div>
            {(rating != null || status) && (
              <div className="shrink-0 text-right">
                {rating != null && (
                  <div className="flex items-center justify-end gap-1 font-medium text-neutral-800 dark:text-neutral-100">
                    <Star size={14} className="fill-amber-400 text-amber-400" /> {rating}
                  </div>
                )}
                {userRatingsTotal != null && <p className="m-0 text-[12px] text-neutral-500">{userRatingsTotal.toLocaleString()} reviews</p>}
                {status && <p className={`m-0 mt-0.5 text-[12px] font-medium ${status.cls}`}>{status.text}</p>}
              </div>
            )}
          </div>

          <div className="flex items-start px-3 py-4">
            <ActionButton icon={Navigation} label="Directions" primary onClick={() => window.open(mapsUrl, "_blank", "noopener,noreferrer")} />
            <ActionButton icon={Phone} label="Call" disabled={!phone} onClick={() => window.open(`tel:${phone}`, "_self")} />
            <ActionButton icon={Globe} label="Website" disabled={!website} onClick={() => window.open(website, "_blank", "noopener,noreferrer")} />
            <ActionButton icon={Share2} label="Share" onClick={share} />
          </div>

          <div className="flex gap-5 border-b border-neutral-100 px-5 pt-3 dark:border-neutral-800">
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`-mb-px border-b-2 pb-2 text-[13.5px] font-medium transition ${
                  tab === t ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-neutral-500 hover:text-neutral-700 dark:text-neutral-400"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="px-5 py-4">
            {tab === "Overview" && (
              <>
                <h3 className="m-0 mb-2 text-[15px] font-semibold text-neutral-900 dark:text-neutral-100">Quick facts</h3>
                <p className="m-0 text-[13.5px] leading-relaxed text-neutral-700 dark:text-neutral-300">{facts}</p>
                {placeId && <p className="m-0 mt-4 break-all text-[11px] text-neutral-400">Place ID: {placeId}</p>}
              </>
            )}
            {tab === "Photos" &&
              (photoUrls.length ? (
                <div className="grid grid-cols-2 gap-2">
                  {photoUrls.map((url, i) => (
                    <button
                      key={url + i}
                      type="button"
                      onClick={() => {
                        setActivePhoto(i);
                        setTab("Overview");
                      }}
                      className="aspect-square overflow-hidden rounded-lg"
                    >
                      <img src={url} alt={`${name || "Place"} photo ${i + 1}`} className="h-full w-full object-cover transition hover:scale-105" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="m-0 text-[13.5px] text-neutral-500">No photos available.</p>
              ))}
            {tab === "Hours" &&
              (openingHours?.weekday_text?.length ? (
                <div className="flex flex-col gap-1.5">
                  {openingHours.weekday_text.map((d) => (
                    <p key={d} className="m-0 text-[13.5px] text-neutral-600 dark:text-neutral-300">
                      {d}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="m-0 text-[13.5px] text-neutral-500">Opening hours unavailable.</p>
              ))}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
