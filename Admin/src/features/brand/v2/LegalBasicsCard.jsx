import { useState } from "react";
import { Scale, Pencil, AlertTriangle, Check, Tag, Building2, Briefcase, LayoutGrid } from "lucide-react";
import { updateBasicDetails } from "../../onboarding/services/onboardingApi";
import { KYC_PATHS, kycPathLabel, ENTITY_TYPES, entityLabel } from "../../onboarding/onboardingFlow";
import { useCategories } from "../../category/queries/categoryQueries";
import { useSubCategories } from "../../subcategory/queries/subCategoryQueries";
import Loader from "../../../components/common/Loader";
import { Notice } from "../BrandAdminExtras";
import { inputClass } from "../BrandShared";
import { useBrandRaw, useStatusRaw } from "./hooks";
import { V2Card, V2Modal, ModalAlert, FormField, IconBtn, KV, Chip, Btn, Count } from "./shared";
import { v2ErrorText } from "./util";

/* -------------------------------------------------------------------------
 * Legal details, any state (admin guide §6, vendor doc #27):
 * PUT /brands/onboarding/update-basic-details?brandId=. Each section shows
 * what's saved; its pencil opens a modal that sends only its own fields:
 *   names (brandName, legalBusinessName — admin only) · business status
 *   (kycPath, sent alone) · entity · category + subcategories (together).
 * Leaving the GST path removes the GSTIN from the brand (D110) — the modal
 * asks first. Rules the server still applies: ENTITY_FROM_GST,
 * REGISTRATION_STATUS_LOCKED, SUBCATEGORY_LIMIT, ONBOARDING_SCREEN_MISMATCH.
 * ---------------------------------------------------------------------- */

const LEGAL_MIN = 2;
const LEGAL_MAX = 200;
const rows = (res) => {
  const d = res?.data;
  const list = Array.isArray(d) ? d : d?.data ?? d?.categories ?? d?.subCategories ?? d?.docs ?? [];
  return Array.isArray(list) ? list : [];
};

/** update-basic-details for one modal: resolves true on success, keeps the error otherwise. */
function useLegalSave(brandId) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (fields) => {
    setBusy(true);
    setError("");
    try {
      await updateBasicDetails(brandId, fields);
      return true;
    } catch (err) {
      const allowed = err.code === "ENTITY_FROM_GST" && err.details?.acceptedEntityTypes?.length ? ` Allowed: ${err.details.acceptedEntityTypes.map(entityLabel).join(", ")}.` : "";
      setError(`${v2ErrorText(err)}${allowed}`);
      setBusy(false);
      return false;
    }
  };
  return { busy, error, save };
}

function SaveFooter({ busy, disabled, label, onCancel }) {
  return (
    <>
      <Btn onClick={onCancel} disabled={busy}>
        Cancel
      </Btn>
      <Btn type="submit" tone="primary" busy={busy} disabled={disabled}>
        <Check size={13} /> {label}
      </Btn>
    </>
  );
}

/** Selectable option card (radio) used by the status and entity modals. */
function OptionCard({ name, value, checked, onChange, disabled, label, description, extra, current }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 ring-1 transition-colors ${
        checked ? "bg-emerald-400/5 ring-emerald-500/50" : "ring-neutral-200 hover:bg-neutral-50 dark:ring-neutral-800 dark:hover:bg-neutral-800/40"
      } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} disabled={disabled} className="mt-0.5 accent-emerald-600" />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-neutral-900 dark:text-neutral-50">
          {label}
          {current && <Chip tone="neutral">Current</Chip>}
        </span>
        {description && <span className="mt-0.5 block text-[12px] text-neutral-500">{description}</span>}
        {extra && <span className="mt-1 block text-[11.5px] text-neutral-400">{extra}</span>}
      </span>
    </label>
  );
}

/* ---- Modals ------------------------------------------------------------ */

function NamesModal({ brandId, raw, limits, onClose, onSaved }) {
  const [brandName, setBrandName] = useState(raw.brandName || "");
  const [legal, setLegal] = useState(raw.legalBusinessName || "");
  const { busy, error, save } = useLegalSave(brandId);
  const min = limits?.brandNameMinLength ?? 2;
  const max = limits?.brandNameMaxLength ?? 25;
  const b = brandName.trim();
  const l = legal.trim();
  const fields = {};
  if (b !== (raw.brandName || "")) fields.brandName = b;
  if (l !== (raw.legalBusinessName || "")) fields.legalBusinessName = l;
  const brandBad = fields.brandName != null && (b.length < min || b.length > max);
  const legalBad = fields.legalBusinessName != null && (l.length < LEGAL_MIN || l.length > LEGAL_MAX);
  const blocked = !Object.keys(fields).length || brandBad || legalBad;

  const submit = async () => {
    if (blocked || busy) return;
    if (await save(fields)) onSaved("Names saved.");
  };

  return (
    <V2Modal
      icon={Tag}
      tint="violet"
      title="Edit names"
      subtitle="The brand name is what customers see. The legal name comes from the PAN / GST record — only admin can correct it."
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={<SaveFooter busy={busy} disabled={blocked} label="Save names" onCancel={onClose} />}
    >
      <FormField label="Brand name" required hint={`${min}–${max} characters.`} error={brandBad ? `Use ${min}–${max} characters.` : null} aside={<Count value={brandName} max={max} />}>
        <input value={brandName} onChange={(e) => setBrandName(e.target.value)} maxLength={max} autoFocus disabled={busy} className={inputClass} />
      </FormField>
      <FormField
        label="Legal name"
        required
        hint={`${LEGAL_MIN}–${LEGAL_MAX} characters, as on the PAN / GST record.`}
        error={legalBad ? `Use ${LEGAL_MIN}–${LEGAL_MAX} characters.` : null}
        aside={<Count value={legal} max={LEGAL_MAX} />}
      >
        <textarea value={legal} onChange={(e) => setLegal(e.target.value)} rows={2} maxLength={LEGAL_MAX} disabled={busy} className={`${inputClass} resize-none`} />
      </FormField>
      {error && <ModalAlert>{error}</ModalAlert>}
    </V2Modal>
  );
}

function PathModal({ brandId, current, onClose, onSaved }) {
  const [kycPath, setKycPath] = useState(current || "");
  const [ack, setAck] = useState(false);
  const { busy, error, save } = useLegalSave(brandId);
  const leavingGst = current === "GST" && Boolean(kycPath) && kycPath !== "GST";
  const blocked = !kycPath || kycPath === current || (leavingGst && !ack);

  const submit = async () => {
    if (blocked || busy) return;
    if (await save({ kycPath })) onSaved(`Business status set to ${kycPathLabel(kycPath)}.`);
  };

  return (
    <V2Modal
      icon={Building2}
      tint="violet"
      title="Edit business status"
      subtitle="Decides which verification steps the brand goes through."
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={<SaveFooter busy={busy} disabled={blocked} label="Save status" onCancel={onClose} />}
    >
      <div role="radiogroup" aria-label="Business status" className="space-y-2">
        {KYC_PATHS.map((p) => (
          <OptionCard
            key={p.value}
            name="kycPath"
            value={p.value}
            checked={kycPath === p.value}
            onChange={() => {
              setKycPath(p.value);
              setAck(false);
            }}
            disabled={busy}
            label={p.label}
            description={p.description}
            extra={`Steps: ${p.next}`}
            current={p.value === current}
          />
        ))}
      </div>
      {leavingGst && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-amber-400/10 px-3.5 py-3 text-[12px] text-amber-800 dark:text-amber-300">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} disabled={busy} className="mt-0.5 accent-amber-500" />
          <span>
            <AlertTriangle size={12} className="mr-1 inline" />
            Leaving the GST path removes the GSTIN from this brand (the GST record stays on file). To come back, the GST must be verified and saved again.
          </span>
        </label>
      )}
      {error && <ModalAlert>{error}</ModalAlert>}
    </V2Modal>
  );
}

function EntityModal({ brandId, current, path, onClose, onSaved }) {
  const [entity, setEntity] = useState(current || "");
  const { busy, error, save } = useLegalSave(brandId);
  const blocked = !entity || entity === current;

  const submit = async () => {
    if (blocked || busy) return;
    if (await save({ businessEntityType: entity })) onSaved(`Business entity set to ${entityLabel(entity)}.`);
  };

  return (
    <V2Modal
      icon={Briefcase}
      tint="violet"
      title="Edit business entity"
      subtitle={path === "GST" ? "On the GST path it must match the GST constitution." : "The legal structure of the business."}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={<SaveFooter busy={busy} disabled={blocked} label="Save entity" onCancel={onClose} />}
    >
      <div role="radiogroup" aria-label="Business entity" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ENTITY_TYPES.map((t) => (
          <OptionCard
            key={t.value}
            name="entity"
            value={t.value}
            checked={entity === t.value}
            onChange={() => setEntity(t.value)}
            disabled={busy}
            label={t.label}
            description={t.hint}
            current={t.value === current}
          />
        ))}
      </div>
      {error && <ModalAlert>{error}</ModalAlert>}
    </V2Modal>
  );
}

function CategoryModal({ brandId, raw, maxSub, onClose, onSaved }) {
  const original = { cat: raw.category?._id || raw.categoryId || "", subs: (raw.subCategoryIds || []).map(String) };
  const [categoryId, setCategoryId] = useState(original.cat);
  const [subIds, setSubIds] = useState(original.subs);
  const { busy, error, save } = useLegalSave(brandId);
  const catsQuery = useCategories({ page: 1, limit: 100 }, { select: rows });
  const subsQuery = useSubCategories({ page: 1, limit: 100, categoryId }, { enabled: Boolean(categoryId), select: rows });
  const max = maxSub ?? 3;
  const changed = categoryId !== original.cat || [...subIds].sort().join(",") !== [...original.subs].sort().join(",");
  const blocked = !changed || !categoryId || !subIds.length;
  const atMax = subIds.length >= max;
  const toggle = (id) => setSubIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= max ? s : [...s, id]));

  const submit = async () => {
    if (blocked || busy) return;
    if (await save({ categoryId, subCategoryIds: subIds })) onSaved("Category saved.");
  };

  return (
    <V2Modal
      icon={LayoutGrid}
      tint="violet"
      title="Edit category"
      subtitle="One category and the subcategories the brand works in. Live vouchers keep the subcategory they were made with."
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={<SaveFooter busy={busy} disabled={blocked} label="Save category" onCancel={onClose} />}
    >
      <FormField label="Category" required>
        <select
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setSubIds([]);
          }}
          disabled={busy}
          className={inputClass}
        >
          <option value="" disabled>
            {catsQuery.isPending ? "Loading…" : "Pick a category"}
          </option>
          {(catsQuery.data || []).map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
      </FormField>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-neutral-700 dark:text-neutral-300">
            Subcategories<span className="ml-0.5 text-red-600 dark:text-red-400">*</span>
          </span>
          <span className={`text-[11.5px] tabular-nums ${atMax ? "font-semibold text-amber-700 dark:text-amber-300" : "text-neutral-500"}`}>
            {subIds.length}/{max} selected
          </span>
        </div>
        {!categoryId ? (
          <p className="text-[12px] text-neutral-500">Pick a category first.</p>
        ) : subsQuery.isLoading ? (
          <Loader variant="inline" label="Loading subcategories…" />
        ) : (subsQuery.data || []).length === 0 ? (
          <p className="text-[12px] text-neutral-500">This category has no subcategories.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {subsQuery.data.map((s) => {
              const id = String(s._id);
              const on = subIds.includes(id);
              const off = !on && atMax;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => toggle(id)}
                  disabled={busy || off}
                  aria-pressed={on}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-medium ring-1 transition-colors disabled:cursor-not-allowed ${
                    on
                      ? "bg-emerald-400/15 text-emerald-700 ring-emerald-400/50 dark:text-emerald-300"
                      : off
                        ? "text-neutral-400 ring-neutral-200 dark:text-neutral-600 dark:ring-neutral-800"
                        : "text-neutral-600 ring-neutral-200 hover:bg-neutral-50 dark:text-neutral-300 dark:ring-neutral-700 dark:hover:bg-neutral-800/40"
                  }`}
                >
                  {on && <Check size={12} strokeWidth={3} />}
                  {s.name}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {error && <ModalAlert>{error}</ModalAlert>}
    </V2Modal>
  );
}

/* ---- Card -------------------------------------------------------------- */

function Section({ title, editLabel, onEdit, children }) {
  return (
    <div className="rounded-2xl bg-white/60 p-3.5 ring-1 ring-neutral-200/60 dark:bg-neutral-950/40 dark:ring-white/5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="text-[11.5px] font-semibold uppercase tracking-wide text-neutral-500">{title}</p>
        {onEdit && <IconBtn icon={Pencil} label={editLabel} onClick={onEdit} />}
      </div>
      {children}
    </div>
  );
}

const SectionNote = ({ children }) => <p className="mt-2 text-[11.5px] normal-case text-neutral-500">{children}</p>;

export default function LegalBasicsCard({ brandId, readOnly = false }) {
  const rawQuery = useBrandRaw(brandId);
  const statusQuery = useStatusRaw(brandId);
  const raw = rawQuery.data;
  const status = statusQuery.data;
  const [modal, setModal] = useState(null); // "names" | "path" | "entity" | "category"
  const [notice, setNotice] = useState("");

  if (readOnly) return null;

  const open = (name) => {
    setNotice("");
    setModal(name);
  };
  const close = () => setModal(null);
  const saved = (text) => {
    setModal(null);
    setNotice(text);
  };

  const path = status?.kycPath;
  const pathInfo = KYC_PATHS.find((p) => p.value === path);
  const subs = Array.isArray(raw?.subCategories) && raw.subCategories.length ? raw.subCategories : raw?.subCategory ? [raw.subCategory] : [];

  return (
    <V2Card
      icon={Scale}
      tint="violet"
      title="Legal details"
      subtitle={<span className="normal-case">Admin can correct these in any state — the vendor is notified after submit.</span>}
    >
      {!raw || !status ? (
        <Loader variant="inline" label="Loading legal details…" />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <Section title="Names" editLabel="Edit names" onEdit={() => open("names")}>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <KV label="Brand name" value={raw.brandName} />
              <KV label="Legal name">
                {raw.legalBusinessName ? <span title={raw.legalBusinessName}>{raw.legalBusinessName}</span> : <span className="font-normal text-neutral-400">Not set</span>}
              </KV>
            </div>
          </Section>

          <Section title="Business status" editLabel="Edit business status" onEdit={() => open("path")}>
            <KV label="Status" value={path ? kycPathLabel(path) : null} empty="Not chosen" />
            {pathInfo && <SectionNote>{pathInfo.description}</SectionNote>}
          </Section>

          <Section title="Business entity" editLabel="Edit business entity" onEdit={path === "UNREGISTERED" ? undefined : () => open("entity")}>
            <KV label="Entity" value={raw.businessEntityType ? entityLabel(raw.businessEntityType) : null} />
            {path === "UNREGISTERED" ? (
              <SectionNote>Set automatically for a business that isn't registered.</SectionNote>
            ) : path === "GST" ? (
              <SectionNote>On the GST path it must match the GST constitution.</SectionNote>
            ) : null}
          </Section>

          <Section title="Category" editLabel="Edit category" onEdit={() => open("category")}>
            <KV label="Category" value={raw.category?.name} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {subs.length ? (
                subs.map((s) => (
                  <Chip key={s._id} tone="violet">
                    {s.name}
                  </Chip>
                ))
              ) : (
                <span className="text-[12px] text-neutral-400">No subcategories</span>
              )}
            </div>
          </Section>
        </div>
      )}

      {notice && (
        <Notice>
          <span className="normal-case">{notice}</span>
        </Notice>
      )}

      {modal === "names" && <NamesModal brandId={brandId} raw={raw} limits={status?.limits} onClose={close} onSaved={saved} />}
      {modal === "path" && <PathModal brandId={brandId} current={path} onClose={close} onSaved={saved} />}
      {modal === "entity" && <EntityModal brandId={brandId} current={raw?.businessEntityType} path={path} onClose={close} onSaved={saved} />}
      {modal === "category" && <CategoryModal brandId={brandId} raw={raw} maxSub={status?.limits?.maxSubCategories} onClose={close} onSaved={saved} />}
    </V2Card>
  );
}
