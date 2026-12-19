import { useState } from "react";
import { Check, MapPin } from "lucide-react";
import { saveBillingAddress } from "../../onboarding/services/onboardingApi";
import { INDIAN_STATES, PIN_RE } from "../../onboarding/onboardingFlow";
import { Notice } from "../BrandAdminExtras";
import { inputClass } from "../BrandShared";
import { Btn, FormField, ModalAlert, V2Modal } from "./shared";
import { v2ErrorText } from "./util";

/* -------------------------------------------------------------------------
 * Billing address form (admin guide §8, #25f → vendor doc #32b).
 * PUT /brands/billing-address?brandId= — outlet-address fields +
 * coordinates [lng, lat]. Coordinates are typed by hand for now (Google
 * Places comes in Milestone C). "Same as GST" only prefills from
 * gstAddress. With a GSTIN the state must be the GSTIN's state — the
 * server answers 422 BILLING_STATE_GSTIN_MISMATCH otherwise. There is no
 * delete (409 BILLING_ADDRESS_NOT_DELETABLE).
 *
 * Two wrappers over one hook + one set of fields:
 *  - BillingAddressModal — the brand page's billing card (edit in a modal).
 *  - default BillingAddressForm — inline, inside the plan-grant modal.
 * ---------------------------------------------------------------------- */

const LINE1_MAX = 300;

// Match a saved / suggested state ("madhya pradesh") to the list spelling.
const matchState = (s) => INDIAN_STATES.find((x) => x.toLowerCase() === String(s || "").trim().toLowerCase()) || (s ? String(s) : "");

function toForm(a) {
  const c = Array.isArray(a?.coordinates) ? a.coordinates : null;
  return {
    addressLine1: a?.addressLine1 || "",
    addressLine2: a?.addressLine2 || "",
    landmark: a?.landmark || "",
    city: a?.city || "",
    district: a?.district || "",
    state: matchState(a?.state),
    zipcode: a?.zipcode || a?.pin || "",
    lng: c ? String(c[0]) : "",
    lat: c ? String(c[1]) : "",
  };
}

function problems(f) {
  const p = {};
  if (!f.addressLine1.trim()) p.addressLine1 = "Required.";
  else if (f.addressLine1.trim().length > LINE1_MAX) p.addressLine1 = `At most ${LINE1_MAX} characters.`;
  if (!f.city.trim()) p.city = "Required.";
  if (!f.state.trim()) p.state = "Required.";
  if (!PIN_RE.test(f.zipcode.trim())) p.zipcode = "Enter the 6-digit PIN code.";
  const lng = Number(f.lng);
  const lat = Number(f.lat);
  if (f.lng.trim() === "" || !Number.isFinite(lng) || lng < -180 || lng > 180) p.lng = "Longitude: −180 to 180.";
  if (f.lat.trim() === "" || !Number.isFinite(lat) || lat < -90 || lat > 90) p.lat = "Latitude: −90 to 90.";
  return p;
}

function toBody(f) {
  const body = {
    addressLine1: f.addressLine1.trim(),
    city: f.city.trim(),
    state: f.state.trim(),
    zipcode: f.zipcode.trim(),
    country: "india",
    coordinates: [Number(f.lng), Number(f.lat)],
  };
  ["addressLine2", "landmark", "district"].forEach((k) => {
    if (f[k].trim()) body[k] = f[k].trim();
  });
  return body;
}

/** Form state, checks and save. `submit()` resolves true once saved. */
function useBillingAddressForm({ brandId, initial, gstAddress, onSaved }) {
  const [form, setForm] = useState(() => toForm(initial));
  const [sameAsGst, setSameAsGst] = useState(false);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errs = problems(form);
  const invalid = Object.keys(errs).length > 0;
  const gstState = gstAddress?.state ? matchState(gstAddress.state) : "";
  const stateClash = Boolean(gstState && form.state && gstState.toLowerCase() !== form.state.toLowerCase());
  const stateOptions = form.state && !INDIAN_STATES.includes(form.state) ? [form.state, ...INDIAN_STATES] : INDIAN_STATES;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const toggleSameAsGst = (checked) => {
    setSameAsGst(checked);
    // Prefill only — coordinates stay as typed (the GST address has none).
    if (checked && gstAddress) setForm((f) => ({ ...toForm(gstAddress), lng: f.lng, lat: f.lat }));
  };

  const submit = async () => {
    setTouched(true);
    if (invalid || busy) return false;
    setBusy(true);
    setError("");
    try {
      const res = await saveBillingAddress(brandId, toBody(form));
      setBusy(false);
      onSaved?.(res?.data?.billingAddress ?? null);
      return true;
    } catch (err) {
      if (err.code === "BILLING_STATE_GSTIN_MISMATCH") {
        const d = err.details || {};
        setError(`The state must be the GSTIN's state${d.gstinState ? ` (${d.gstinState})` : ""}${d.billingState ? ` — you picked ${d.billingState}` : ""}.`);
      } else {
        setError(v2ErrorText(err));
      }
      setBusy(false);
      return false;
    }
  };

  // Shown only after a save attempt.
  const fieldError = (k) => (touched && errs[k]) || null;

  return { form, set, sameAsGst, toggleSameAsGst, touched, invalid, busy, error, submit, fieldError, gstState, stateClash, stateOptions };
}

function GroupTitle({ children }) {
  return <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">{children}</p>;
}

/** The fields: "Same as GST", address, location. No buttons, no form tag. */
function BillingAddressFields({ f, gstAddress, gstin }) {
  const ring = (k) => (f.fieldError(k) ? "ring-1 ring-red-400/60" : "");
  return (
    <>
      {gstAddress && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-neutral-50 px-3.5 py-3 ring-1 ring-neutral-200/70 dark:bg-neutral-950/50 dark:ring-white/5">
          <input type="checkbox" checked={f.sameAsGst} onChange={(e) => f.toggleSameAsGst(e.target.checked)} disabled={f.busy} className="mt-0.5 accent-emerald-600" />
          <span className="min-w-0">
            <span className="block text-[12.5px] font-medium text-neutral-800 dark:text-neutral-200">Same as GST address{gstin ? ` (${gstin})` : ""}</span>
            <span className="block text-[11.5px] text-neutral-500">Fills the address from the GST record. Coordinates stay as typed.</span>
          </span>
        </label>
      )}

      <div>
        <GroupTitle>Address</GroupTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Address line 1" required error={f.fieldError("addressLine1")} hint="Building, street, area." className="sm:col-span-2">
            <input value={f.form.addressLine1} onChange={f.set("addressLine1")} maxLength={LINE1_MAX} disabled={f.busy} className={`${inputClass} ${ring("addressLine1")}`} />
          </FormField>
          <FormField label="Address line 2">
            <input value={f.form.addressLine2} onChange={f.set("addressLine2")} disabled={f.busy} className={inputClass} />
          </FormField>
          <FormField label="Landmark">
            <input value={f.form.landmark} onChange={f.set("landmark")} disabled={f.busy} className={inputClass} />
          </FormField>
          <FormField label="City" required error={f.fieldError("city")}>
            <input value={f.form.city} onChange={f.set("city")} disabled={f.busy} className={`${inputClass} ${ring("city")}`} />
          </FormField>
          <FormField label="District">
            <input value={f.form.district} onChange={f.set("district")} disabled={f.busy} className={inputClass} />
          </FormField>
          <FormField
            label="State"
            required
            error={f.fieldError("state")}
            hint={f.stateClash ? null : gstin ? "Must be the GSTIN's state." : null}
          >
            <select value={f.form.state} onChange={f.set("state")} disabled={f.busy} className={`${inputClass} ${ring("state")}`}>
              <option value="">Pick a state</option>
              {f.stateOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {f.stateClash && !f.fieldError("state") && (
              <span className="mt-1 block text-[11.5px] text-amber-700 dark:text-amber-300">The GSTIN is from {f.gstState} — the server will refuse another state.</span>
            )}
          </FormField>
          <FormField label="PIN code" required error={f.fieldError("zipcode")}>
            <input
              value={f.form.zipcode}
              onChange={(e) => f.set("zipcode")({ target: { value: e.target.value.replace(/\D/g, "") } })}
              inputMode="numeric"
              maxLength={6}
              disabled={f.busy}
              placeholder="452001"
              className={`${inputClass} font-mono ${ring("zipcode")}`}
            />
          </FormField>
        </div>
      </div>

      <div>
        <GroupTitle>Location</GroupTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Latitude" required error={f.fieldError("lat")}>
            <input value={f.form.lat} onChange={f.set("lat")} inputMode="decimal" disabled={f.busy} placeholder="e.g. 22.7196" className={`${inputClass} font-mono ${ring("lat")}`} />
          </FormField>
          <FormField label="Longitude" required error={f.fieldError("lng")}>
            <input value={f.form.lng} onChange={f.set("lng")} inputMode="decimal" disabled={f.busy} placeholder="e.g. 75.8577" className={`${inputClass} font-mono ${ring("lng")}`} />
          </FormField>
        </div>
        <p className="mt-2 text-[11.5px] text-neutral-500">Typed by hand for now — map search comes later.</p>
      </div>
    </>
  );
}

/** The brand page's billing card: add / edit in a modal. */
export function BillingAddressModal({ brandId, initial, gstAddress, gstin, editing = false, onClose, onSaved }) {
  const f = useBillingAddressForm({ brandId, initial, gstAddress, onSaved });
  return (
    <V2Modal
      icon={MapPin}
      tint="amber"
      title={editing ? "Edit billing address" : "Add billing address"}
      subtitle="The bill-to address on every invoice, plan grant and statement."
      busy={f.busy}
      onClose={onClose}
      onSubmit={f.submit}
      footer={
        <>
          <Btn onClick={onClose} disabled={f.busy}>
            Cancel
          </Btn>
          <Btn type="submit" tone="primary" busy={f.busy} disabled={f.touched && f.invalid}>
            <Check size={13} /> Save billing address
          </Btn>
        </>
      }
    >
      <BillingAddressFields f={f} gstAddress={gstAddress} gstin={gstin} />
      {f.error && <ModalAlert>{f.error}</ModalAlert>}
    </V2Modal>
  );
}

/**
 * Inline form (used inside the plan-grant modal).
 * @param initial     saved billingAddress, or a suggestedAddress to prefill
 * @param gstAddress  GET billing-address → gstAddress (enables "Same as GST")
 * @param gstin       the brand's GSTIN (state rule hint)
 */
export default function BillingAddressForm({ brandId, initial, gstAddress, gstin, submitLabel = "Save billing address", onCancel, onSaved }) {
  const f = useBillingAddressForm({ brandId, initial, gstAddress, onSaved });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        f.submit();
      }}
      className="space-y-4"
      noValidate
    >
      <BillingAddressFields f={f} gstAddress={gstAddress} gstin={gstin} />
      {f.error && <Notice tone="error">{f.error}</Notice>}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Btn onClick={onCancel} disabled={f.busy}>
            Cancel
          </Btn>
        )}
        <Btn type="submit" tone="primary" busy={f.busy} disabled={f.touched && f.invalid}>
          {submitLabel}
        </Btn>
      </div>
    </form>
  );
}
