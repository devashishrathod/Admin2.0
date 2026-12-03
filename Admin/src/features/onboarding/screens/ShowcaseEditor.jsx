import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, FolderPlus, Images, Loader2, Pencil, Play, Plus, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { useBrandShowcase } from "../../brand/queries/showcaseQueries";
import {
  createShowcaseSection,
  updateShowcaseSection,
  deleteShowcaseSection,
  addShowcaseMedia,
  deleteShowcaseMedia,
} from "../../brand/services/showcaseApi";
import { errorText } from "../onboardingFlow";

/* -------------------------------------------------------------------------
 * Showcase albums on BRAND_PROFESSIONAL_DETAILS — the same editor the vendor
 * panel shows on this screen (VenderPanel src/features/outlets/setup/
 * components/brandOutlet/ShowcaseAlbumsEditor.jsx): preset chips, one card
 * per album with an editable name, a minimum-items bar, and a media grid
 * whose first tile uploads. Every video asks for a poster first.
 *
 * Saved albums come from the shared showcase query (useBrandShowcase), so
 * they always carry the server's ids; every write is followed by a refetch
 * (the shared interceptor also invalidates ["showcase"]). Local state only
 * holds what isn't on the server yet: an album being created, files being
 * uploaded or waiting for a poster, and unsaved name edits.
 *
 * Left out on purpose: the vendor's per-photo month tag on Ambience albums
 * — it is local-only there and never reaches the server.
 * ---------------------------------------------------------------------- */

// Vendor constants (constants/brandOutletConstants.js). The server enforces
// the real limits (the plan's album count, the settings' minimum); these
// drive the hints and the upload tile.
const MAX_ALBUMS = 5;
const MIN_ITEMS_PER_ALBUM = 3;
const MAX_ITEMS_PER_ALBUM = 15;
const MAX_VIDEOS_PER_ALBUM = 5;
const QUICK_ALBUM_PRESETS = ["Gallery", "Menu", "Ambience", "Event"];

let localIdCounter = 0;
const nextLocalId = (prefix) => `${prefix}-${++localIdCounter}`;

// Section detail nests the file under `item.media` (super admin doc A-5).
function toMedia(item, index, deleting) {
  const type = String(item?.type ?? item?.media?.kind ?? "").toUpperCase();
  const id = item?._id ?? item?.id ?? item?.mediaId ?? null;
  return {
    id: id ?? `server-${index}`,
    hasId: Boolean(id),
    type: type === "VIDEO" ? "video" : "image",
    preview: item?.media?.url ?? item?.url ?? "",
    thumbnail: item?.media?.thumbnail ?? item?.thumbnail ?? "",
    isShowInVideoClips: Boolean(item?.isShowInVideoClips),
    status: id && deleting[id] ? "deleting" : "idle",
    error: "",
    server: true,
  };
}

const withoutKey = (obj, key) => {
  const next = { ...obj };
  delete next[key];
  return next;
};

export default function ShowcaseEditor({ brandId }) {
  const query = useBrandShowcase(brandId);
  const { refetch } = query;
  const [newAlbumName, setNewAlbumName] = useState("");
  const [showAddInput, setShowAddInput] = useState(false);
  const [pendingAlbums, setPendingAlbums] = useState([]); // [{ id, name }] being created
  const [pendingMedia, setPendingMedia] = useState({}); // albumId → staged files
  const [nameDrafts, setNameDrafts] = useState({}); // albumId → unsaved name
  const [albumState, setAlbumState] = useState({}); // albumId → { status, error }
  const [deletingMedia, setDeletingMedia] = useState({}); // mediaId → true
  const [confirmDelete, setConfirmDelete] = useState(null); // albumId
  const [videoQueue, setVideoQueue] = useState([]); // [{ albumId, media }] waiting for a poster
  const [videoBusy, setVideoBusy] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const [toast, setToast] = useState("");
  const fileInputs = useRef({});

  const showError = (err) => setToast(typeof err === "string" ? err : errorText(err));

  const albums = useMemo(
    () => [
      ...(query.data ?? []).map((s) => ({
        id: s._id,
        name: nameDrafts[s._id] ?? s.title ?? "",
        serverName: s.title ?? "",
        persisted: true,
        status: albumState[s._id]?.status || "idle",
        error: albumState[s._id]?.error || "",
        media: [...(s.medias || []).map((m, i) => toMedia(m, i, deletingMedia)), ...(pendingMedia[s._id] || [])],
      })),
      ...pendingAlbums.map((a) => ({ ...a, serverName: a.name, persisted: false, status: "creating", error: "", media: [] })),
    ],
    [query.data, nameDrafts, albumState, deletingMedia, pendingMedia, pendingAlbums]
  );

  const canAddAlbum = !query.isPending && albums.length < MAX_ALBUMS;
  const currentVideoJob = videoQueue[0] || null;

  const patchAlbumState = (id, patch) => setAlbumState((s) => (patch ? { ...s, [id]: patch } : withoutKey(s, id)));

  const patchPending = (albumId, ids, patch) =>
    setPendingMedia((p) => ({ ...p, [albumId]: (p[albumId] || []).map((m) => (ids.has(m.id) ? { ...m, ...patch } : m)) }));

  const dropPending = (albumId, ids) =>
    setPendingMedia((p) => {
      (p[albumId] || []).forEach((m) => ids.has(m.id) && URL.revokeObjectURL(m.preview));
      return { ...p, [albumId]: (p[albumId] || []).filter((m) => !ids.has(m.id)) };
    });

  // ── Create an album ─────────────────────────────────────────────
  const addAlbum = async () => {
    const title = newAlbumName.trim();
    if (!title || !canAddAlbum) return;
    const tempId = nextLocalId("album");
    setPendingAlbums((p) => [...p, { id: tempId, name: title }]);
    setNewAlbumName("");
    setShowAddInput(false);
    try {
      await createShowcaseSection({ brandId, title, description: "", sortOrder: albums.length + 1, sectionType: "CUSTOM" });
      await refetch();
    } catch (err) {
      showError(err);
    } finally {
      setPendingAlbums((p) => p.filter((a) => a.id !== tempId));
    }
  };

  // ── Rename (saved on blur, not per keystroke) ───────────────────
  const saveAlbumName = async (album) => {
    const draft = nameDrafts[album.id];
    if (draft === undefined || !album.persisted) return;
    const title = draft.trim();
    const clearDraft = () => setNameDrafts((d) => withoutKey(d, album.id));
    if (title === album.serverName) return clearDraft();
    if (title.length < 2) {
      clearDraft();
      patchAlbumState(album.id, { status: "error", error: "An album name needs 2–60 characters." });
      return;
    }
    patchAlbumState(album.id, { status: "saving", error: "" });
    try {
      await updateShowcaseSection(album.id, { title }, brandId);
      await refetch();
      patchAlbumState(album.id, null);
    } catch (err) {
      patchAlbumState(album.id, { status: "error", error: errorText(err) });
      showError(err);
    } finally {
      clearDraft();
    }
  };

  // ── Delete an album (asks first when it has media) ──────────────
  const removeAlbum = async (album) => {
    if (!album.persisted) return;
    if (album.media.length && confirmDelete !== album.id) {
      setConfirmDelete(album.id);
      return;
    }
    setConfirmDelete(null);
    patchAlbumState(album.id, { status: "deleting", error: "" });
    try {
      await deleteShowcaseSection(album.id, brandId);
      await refetch();
      patchAlbumState(album.id, null);
      setPendingMedia((p) => withoutKey(p, album.id));
      setVideoQueue((q) => q.filter((job) => job.albumId !== album.id));
    } catch (err) {
      patchAlbumState(album.id, { status: "error", error: errorText(err) });
      showError(err);
    }
  };

  // ── Upload a batch of staged files, then show the saved ones ────
  const uploadBatch = async (albumId, items, { isShowInVideoClips, posters }) => {
    const ids = new Set(items.map((m) => m.id));
    patchPending(albumId, ids, { status: "uploading", error: "" });
    try {
      await addShowcaseMedia(albumId, items.map((m) => m.file), { isShowInVideoClips, posters });
      await refetch();
      dropPending(albumId, ids);
    } catch (err) {
      patchPending(albumId, ids, { status: "error", error: errorText(err) });
      showError(err);
    }
  };

  // Photos upload straight away; each video waits for its poster.
  const handleFiles = async (album, e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = "";
    if (!picked.length) return;
    if (!album.persisted) {
      showError("This album is still saving — wait a moment and try again.");
      return;
    }
    let videos = album.media.filter((m) => m.type === "video").length;
    const slots = MAX_ITEMS_PER_ALBUM - album.media.length;
    const staged = [];
    for (const file of picked) {
      if (staged.length >= slots) break;
      const isVideo = file.type.startsWith("video");
      if (isVideo) {
        if (videos >= MAX_VIDEOS_PER_ALBUM) continue;
        videos += 1;
      }
      staged.push({
        id: nextLocalId("media"),
        type: isVideo ? "video" : "image",
        file,
        preview: URL.createObjectURL(file),
        thumbnail: "",
        isShowInVideoClips: false,
        status: isVideo ? "pending-poster" : "uploading",
        error: "",
        server: false,
      });
    }
    if (staged.length < picked.length) {
      showError(`Some files were skipped — an album holds up to ${MAX_ITEMS_PER_ALBUM} items, ${MAX_VIDEOS_PER_ALBUM} of them videos.`);
    }
    if (!staged.length) return;

    setPendingMedia((p) => ({ ...p, [album.id]: [...(p[album.id] || []), ...staged] }));
    const stagedVideos = staged.filter((m) => m.type === "video");
    const photos = staged.filter((m) => m.type === "image");
    if (stagedVideos.length) setVideoQueue((q) => [...q, ...stagedVideos.map((media) => ({ albumId: album.id, media }))]);
    if (photos.length) await uploadBatch(album.id, photos, { isShowInVideoClips: false, posters: [] });
  };

  const confirmVideo = async ({ poster, isShowInVideoClips }) => {
    if (!currentVideoJob) return;
    setVideoBusy(true);
    await uploadBatch(currentVideoJob.albumId, [currentVideoJob.media], { isShowInVideoClips, posters: [poster] });
    setVideoBusy(false);
    setVideoQueue((q) => q.slice(1));
  };

  // No poster, no upload — the server refuses a video without one.
  const cancelVideo = () => {
    if (!currentVideoJob) return;
    dropPending(currentVideoJob.albumId, new Set([currentVideoJob.media.id]));
    setVideoQueue((q) => q.slice(1));
  };

  // ── Delete one photo / video ────────────────────────────────────
  const removeMedia = async (album, m) => {
    if (!m.server) {
      if (m.status === "uploading") return;
      dropPending(album.id, new Set([m.id]));
      setVideoQueue((q) => q.filter((job) => job.media.id !== m.id));
      return;
    }
    if (!m.hasId) return;
    setDeletingMedia((d) => ({ ...d, [m.id]: true }));
    try {
      await deleteShowcaseMedia(album.id, m.id, brandId);
      await refetch();
    } catch (err) {
      showError(err);
    } finally {
      setDeletingMedia((d) => withoutKey(d, m.id));
    }
  };

  const presets = QUICK_ALBUM_PRESETS.filter((p) => !albums.some((a) => a.name.trim().toLowerCase().startsWith(p.toLowerCase())));

  return (
    <div className="flex flex-col">
      {toast && (
        <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-red-200/80 bg-red-50/80 px-3 py-2.5 text-[13px] text-red-800 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200">
          <AlertTriangle size={15} className="mt-px shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{toast}</span>
          <button type="button" onClick={() => setToast("")} aria-label="Dismiss" className="shrink-0 rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-500/20">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Add an album: preset chips + a custom name */}
      {canAddAlbum || query.isPending ? (
        <div className="mb-5">
          <p className="m-0 mb-2 text-[11px] font-bold uppercase tracking-[0.06em] text-neutral-500 dark:text-neutral-400">Add an album</p>
          <div className="flex flex-wrap items-center gap-2">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={!canAddAlbum}
                onClick={() => {
                  setNewAlbumName(`${preset} `);
                  setShowAddInput(true);
                }}
                className="inline-flex min-h-9 items-center gap-1 rounded-full bg-emerald-50 px-3.5 text-[12px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30 dark:hover:bg-emerald-500/20"
              >
                <Plus size={13} strokeWidth={2.5} aria-hidden="true" />
                {preset}
              </button>
            ))}
            <button
              type="button"
              disabled={!canAddAlbum}
              onClick={() => setShowAddInput(true)}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-dashed border-neutral-300 px-3.5 text-[12px] font-bold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-600 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <FolderPlus size={13} aria-hidden="true" />
              Custom album
            </button>
          </div>

          {showAddInput && (
            <div className="mt-3 flex flex-col gap-2 rounded-xl bg-neutral-50 p-3 ring-1 ring-inset ring-neutral-200 sm:flex-row dark:bg-neutral-950/40 dark:ring-neutral-700">
              <input
                type="text"
                autoFocus
                value={newAlbumName}
                maxLength={60}
                onChange={(e) => setNewAlbumName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addAlbum();
                  }
                  if (e.key === "Escape") {
                    setShowAddInput(false);
                    setNewAlbumName("");
                  }
                }}
                placeholder="Album name, eg : Gallery Photo"
                className="min-h-10 w-full rounded-lg border border-neutral-300 bg-white px-3.5 text-[14px] text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-emerald-600 focus:ring-[3px] focus:ring-emerald-600/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={addAlbum}
                  disabled={newAlbumName.trim().length < 2}
                  className="min-h-10 flex-1 shrink-0 rounded-lg bg-emerald-700 px-5 text-[13.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
                >
                  Add album
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddInput(false);
                    setNewAlbumName("");
                  }}
                  className="min-h-10 shrink-0 rounded-lg px-4 text-[13.5px] font-medium text-neutral-600 transition-colors hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="m-0 mb-4 text-[12px] font-semibold text-amber-600 dark:text-amber-400">Maximum {MAX_ALBUMS} albums reached.</p>
      )}

      {query.isPending ? (
        <p className="m-0 mb-4 flex items-center gap-1.5 text-[12px] text-neutral-400">
          <Loader2 size={13} className="animate-spin" aria-hidden="true" />
          Loading saved albums…
        </p>
      ) : query.isError ? (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-[12.5px] text-red-600 dark:text-red-400">
          Couldn't load the saved albums. {errorText(query.error)}
          <button type="button" onClick={() => refetch()} className="inline-flex items-center gap-1 font-semibold underline">
            <RefreshCw size={12} /> Try again
          </button>
        </div>
      ) : (
        albums.length === 0 && (
          <div className="mb-4 flex flex-col items-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-neutral-300 px-4 py-6 text-center dark:border-neutral-700">
            <Images size={22} className="text-neutral-400" aria-hidden="true" />
            <p className="m-0 text-[13.5px] font-bold text-neutral-700 dark:text-neutral-200">No albums yet</p>
            <p className="m-0 text-[12px] text-neutral-500 dark:text-neutral-400">Pick one above — Gallery, Menu, Ambience or Event.</p>
          </div>
        )
      )}

      <div className="flex flex-col gap-4">
        {albums.map((album) => {
          const videoCount = album.media.filter((m) => m.type === "video").length;
          const itemCount = album.media.length;
          const albumBusy = album.status === "creating" || album.status === "deleting";
          const canUpload = album.persisted && !albumBusy && itemCount < MAX_ITEMS_PER_ALBUM;
          const minMet = itemCount >= MIN_ITEMS_PER_ALBUM;
          const minProgress = Math.min(100, Math.round((itemCount / MIN_ITEMS_PER_ALBUM) * 100));
          const left = MIN_ITEMS_PER_ALBUM - itemCount;

          return (
            <div
              key={album.id}
              className={`rounded-2xl border bg-white p-4 dark:bg-neutral-900 ${
                minMet ? "border-emerald-200 dark:border-emerald-500/30" : "border-neutral-200 dark:border-neutral-800"
              }`}
            >
              {/* Header: icon + editable name + count + remove */}
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                  <Images size={17} aria-hidden="true" />
                </span>
                <label className="group/name flex min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1.5 py-1 focus-within:bg-neutral-50 focus-within:ring-2 focus-within:ring-emerald-500/30 hover:bg-neutral-50 dark:focus-within:bg-neutral-800/60 dark:hover:bg-neutral-800/60">
                  <input
                    type="text"
                    value={album.name}
                    maxLength={60}
                    onChange={(e) => setNameDrafts((d) => ({ ...d, [album.id]: e.target.value }))}
                    onBlur={() => saveAlbumName(album)}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    disabled={albumBusy || !album.persisted}
                    placeholder="Album name"
                    aria-label="Album name"
                    className="min-w-0 flex-1 bg-transparent text-[15px] font-extrabold text-neutral-900 outline-none disabled:opacity-50 dark:text-neutral-100"
                  />
                  <Pencil size={13} className="shrink-0 text-neutral-400 opacity-60 group-hover/name:opacity-100" aria-hidden="true" />
                </label>
                <span
                  className={`hidden shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold sm:inline-flex ${
                    minMet ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                  }`}
                >
                  {itemCount}/{MAX_ITEMS_PER_ALBUM}
                </span>
                {confirmDelete === album.id ? (
                  <span className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => removeAlbum(album)}
                      className="min-h-8 rounded-lg bg-red-600 px-2.5 text-[12px] font-semibold text-white hover:bg-red-700"
                    >
                      Delete album
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(null)}
                      className="min-h-8 rounded-lg px-2 text-[12px] font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => removeAlbum(album)}
                    disabled={albumBusy || !album.persisted}
                    aria-label={`Remove ${album.name || "album"}`}
                    title="Remove album"
                    className="grid size-9 shrink-0 place-items-center rounded-lg text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-500/10"
                  >
                    {album.status === "deleting" ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                  </button>
                )}
              </div>

              {confirmDelete === album.id && (
                <p className="m-0 mt-2 text-[12px] font-medium text-red-600 dark:text-red-400">
                  This removes the album and its {itemCount} {itemCount === 1 ? "item" : "items"}.
                </p>
              )}
              {album.status === "creating" && <p className="m-0 mt-2 text-[12px] font-semibold text-emerald-600">Creating album…</p>}
              {album.status === "saving" && <p className="m-0 mt-2 text-[12px] font-semibold text-emerald-600">Saving name…</p>}
              {album.status === "error" && album.error && <p className="m-0 mt-2 text-[12px] font-semibold text-red-500">{album.error}</p>}

              {/* Minimum-items progress */}
              <div className="mt-3">
                <div className="flex items-center justify-between gap-3 text-[12px]">
                  <span className={`flex items-center gap-1.5 font-semibold ${minMet ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
                    {minMet ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : <AlertTriangle size={13} aria-hidden="true" />}
                    {minMet ? "Minimum reached" : `Add ${left} more photo or video${left === 1 ? "" : "s"}`}
                  </span>
                  <span className="text-neutral-500 dark:text-neutral-400">
                    {videoCount}/{MAX_VIDEOS_PER_ALBUM} videos
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                  <div className={`h-full rounded-full transition-[width] duration-300 ${minMet ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${minProgress}%` }} />
                </div>
                <p className="m-0 mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                  Photos &amp; videos · at least {MIN_ITEMS_PER_ALBUM} · max {MAX_ITEMS_PER_ALBUM} items, {MAX_VIDEOS_PER_ALBUM} videos
                </p>
              </div>

              <input
                ref={(el) => {
                  fileInputs.current[album.id] = el;
                }}
                type="file"
                accept="image/*,video/*"
                multiple
                className="hidden"
                onChange={(e) => handleFiles(album, e)}
              />

              {/* Media grid — the first tile is the upload button */}
              <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                <button
                  type="button"
                  onClick={() => fileInputs.current[album.id]?.click()}
                  disabled={!canUpload}
                  className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed border-emerald-300 bg-emerald-50/50 text-emerald-700 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:bg-neutral-50 disabled:text-neutral-400 dark:border-emerald-500/40 dark:bg-emerald-500/5 dark:text-emerald-400 dark:hover:bg-emerald-500/10 dark:disabled:border-neutral-700 dark:disabled:bg-neutral-900"
                >
                  <Plus size={20} aria-hidden="true" />
                  <span className="px-1 text-center text-[11px] font-bold leading-tight">Add photo / video</span>
                </button>

                {album.media.map((m) => (
                  <div key={m.id} className="group relative overflow-hidden rounded-xl bg-neutral-100 shadow-sm dark:bg-neutral-800">
                    <button type="button" onClick={() => setPreviewItem(m)} className="block aspect-square w-full" title="Preview">
                      {m.type === "video" ? (
                        <div className="relative flex h-full w-full items-center justify-center bg-neutral-800">
                          {m.thumbnail && <img src={m.thumbnail} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />}
                          <Play size={22} className="relative z-10 fill-white text-white drop-shadow" aria-hidden="true" />
                        </div>
                      ) : (
                        <img src={m.preview} alt="" className="h-full w-full object-cover" />
                      )}
                    </button>

                    {(m.status === "uploading" || m.status === "deleting") && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/60">
                        <Loader2 size={16} className="animate-spin text-white" aria-hidden="true" />
                        <span className="text-[9px] font-semibold text-white">{m.status === "uploading" ? "Uploading…" : "Removing…"}</span>
                      </div>
                    )}
                    {m.status === "pending-poster" && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/60 px-1.5 text-center">
                        <span className="text-[9px] font-semibold leading-tight text-white">Add a poster to upload</span>
                      </div>
                    )}
                    {m.status === "error" && (
                      <div className="absolute inset-x-0 bottom-0 bg-red-600/90 px-1.5 py-1 text-center" title={m.error}>
                        <span className="text-[9px] font-semibold leading-tight text-white">Upload failed</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => removeMedia(album, m)}
                      disabled={m.status === "uploading" || m.status === "deleting" || (m.server && !m.hasId)}
                      aria-label="Remove"
                      title="Remove"
                      className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-white shadow-sm ring-2 ring-white transition-all hover:scale-110 hover:bg-rose-600 disabled:opacity-50 disabled:hover:scale-100 dark:ring-neutral-800"
                    >
                      <X size={13} strokeWidth={2.5} />
                    </button>
                    {m.isShowInVideoClips && (
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[8px] font-bold text-white shadow-sm">Clip</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {previewItem && <MediaPreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />}
      {currentVideoJob && (
        <VideoPosterModal
          key={currentVideoJob.media.id}
          videoUrl={currentVideoJob.media.preview}
          submitting={videoBusy}
          onCancel={cancelVideo}
          onConfirm={confirmVideo}
        />
      )}
    </div>
  );
}

/* ---- Modals -------------------------------------------------------- */

function useEscape(onClose, disabled) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !disabled) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, disabled]);
}

// Every video needs a poster — the server refuses one without
// ("A video needs a poster image"). Collected before the upload starts.
function VideoPosterModal({ videoUrl, submitting, onCancel, onConfirm }) {
  const [poster, setPoster] = useState(null);
  const [isShowInVideoClips, setIsShowInVideoClips] = useState(false);
  const posterUrl = useMemo(() => (poster ? URL.createObjectURL(poster) : null), [poster]);
  useEffect(() => () => posterUrl && URL.revokeObjectURL(posterUrl), [posterUrl]);
  useEscape(onCancel, submitting);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={submitting ? undefined : onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="video-poster-title"
        className="w-full max-w-sm rounded-2xl bg-white shadow-2xl dark:bg-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4">
          <h3 id="video-poster-title" className="m-0 text-[15px] font-bold text-neutral-900 dark:text-neutral-100">Add video</h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-neutral-100 disabled:opacity-50 dark:hover:bg-neutral-800"
          >
            <X size={16} className="text-neutral-500 dark:text-neutral-400" />
          </button>
        </div>

        <div className="px-6 pb-5">
          <p className="m-0 mb-3 text-[12px] text-neutral-400">A poster image is required for every video.</p>
          <video src={videoUrl} muted playsInline preload="metadata" className="mb-3 h-40 w-full rounded-xl bg-black object-cover" />

          <span className="mb-1.5 block text-[12px] font-medium text-neutral-500 dark:text-neutral-400">Poster (required)</span>
          <div className="flex items-center gap-3">
            {posterUrl && <img src={posterUrl} alt="" className="h-20 w-20 rounded-xl object-cover" />}
            <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl bg-neutral-50 text-neutral-400 hover:bg-emerald-50/40 hover:text-emerald-600 dark:bg-neutral-800/60 dark:hover:bg-emerald-500/10">
              <Upload size={16} />
              <span className="text-[10px]">{poster ? "Change" : "Add"}</span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => setPoster(e.target.files?.[0] || null)} />
            </label>
          </div>

          <label className="mt-4 flex cursor-pointer items-center gap-1.5 text-[12px] font-semibold text-neutral-600 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={isShowInVideoClips}
              onChange={(e) => setIsShowInVideoClips(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-emerald-600"
            />
            Show in Video Clips
          </label>
        </div>

        <div className="flex gap-2 border-t border-neutral-100 px-6 py-4 dark:border-white/5">
          <button
            type="button"
            onClick={() => onConfirm({ poster, isShowInVideoClips })}
            disabled={!poster || submitting}
            title={!poster ? "Choose a poster for the video" : undefined}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-400 dark:disabled:bg-neutral-800"
          >
            {submitting && <Loader2 size={14} className="animate-spin" />}
            {submitting ? "Uploading…" : "Upload video"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="shrink-0 rounded-lg px-4 py-2.5 text-[13.5px] font-medium text-neutral-500 transition-colors hover:bg-neutral-100 disabled:opacity-50 dark:text-neutral-400 dark:hover:bg-neutral-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function MediaPreviewModal({ item, onClose }) {
  useEscape(onClose, false);
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Preview" className="relative w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} className="absolute -top-10 right-0 flex items-center gap-1 text-[13px] font-semibold text-white hover:opacity-80">
          <X size={16} /> Close
        </button>
        {item.type === "video" ? (
          <video src={item.preview} poster={item.thumbnail || undefined} controls autoPlay className="max-h-[75vh] w-full rounded-xl bg-black object-contain" />
        ) : (
          <img src={item.preview} alt="Preview" className="max-h-[75vh] w-full rounded-xl bg-black object-contain" />
        )}
      </div>
    </div>,
    document.body
  );
}
