import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Check, Lock, ExternalLink, Info } from "lucide-react";
import { ScreenShell, StepFooter, PrimaryButton, SecondaryButton, Field, RadioCard, Note, Section, StatusBadge, KeyValue, FileDrop, tileCls, inputCls } from "../ui";
import { useStepAction } from "../useStepAction";
import { recordOfflineDeed, saveBillingAddress, grantPlan } from "../services/onboardingApi";
import { useBillingAddress } from "../queries/onboardingQueries";
import {
  INDIAN_STATES,
  PIN_RE,
  GRANT_PAYMENT_MODES,
  GRANT_RULES,
  DEED_NOTE,
  DOCUMENT_RULES,
  PARTNER_AGREEMENT_URL,
  TERMS_URL,
  PARTNER_SUPPORT_EMAIL,
  PARTNER_TERMS,
  errorText,
} from "../onboardingFlow";
import { usePlans } from "../../plan/queries/planQueries";
import Loader from "../../../components/common/Loader";

const payload = (res) => res?.data ?? res ?? {};

/* ---- PARTNERSHIP_DEED --------------------------------------------- */
// The left column is a read-only copy of what the vendor panel shows on
// this screen (document link + terms summary, VenderPanel DeedContent), so
// the admin sees the same terms the vendor agrees to. The admin can't
// accept online for the vendor (accept-partnership is the vendor's). The
// right column shows status.deed: who accepted it and how, or "waiting".
const LINK_CLS = "font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300";
const LABEL_CLS = "m-0 text-[11.5px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400";

function DeedDocument() {
  return (
    <div className="flex flex-col gap-3">
      <div className={`${tileCls} flex flex-col gap-2 p-4`}>
        <p className={LABEL_CLS}>Partnership deed document</p>
        <p className="m-0 text-[13px] leading-relaxed text-neutral-600 dark:text-neutral-400">
          The same agreement the vendor reviews and accepts in the vendor panel.
        </p>
        <a href={PARTNER_AGREEMENT_URL} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1.5 self-start text-[13.5px] ${LINK_CLS}`}>
          <ExternalLink size={14} aria-hidden="true" />
          Open Trydood Partner Agreement
        </a>
      </div>

      <div className={`${tileCls} flex flex-col gap-3.5 p-4`}>
        <p className={LABEL_CLS}>Terms &amp; conditions summary</p>
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {PARTNER_TERMS.map((term, i) => (
            <li key={term.title} className="flex gap-3">
              <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/15 dark:bg-emerald-400/10 dark:text-emerald-300">
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="m-0 text-[13px] font-semibold text-neutral-800 dark:text-neutral-200">{term.title}</p>
                <p className="m-0 mt-0.5 text-[12.5px] leading-relaxed text-neutral-500 dark:text-neutral-400">{term.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="m-0 flex items-start gap-1.5 border-t border-neutral-100 pt-3 text-[12.5px] leading-relaxed text-neutral-500 dark:border-white/5 dark:text-neutral-400">
          <Info size={14} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>
            Full legal text: the partner agreement above and the{" "}
            <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLS}>Terms &amp; Conditions</a>. Queries:{" "}
            <a href={`mailto:${PARTNER_SUPPORT_EMAIL}`} className={LINK_CLS}>{PARTNER_SUPPORT_EMAIL}</a>
          </span>
        </p>
      </div>
    </div>
  );
}

/** "I have read and agree" — as on the vendor panel's deed screen. Ticked and locked once the deed is accepted. */
function DeedAgreeCheckbox({ checked, disabled, onChange }) {
  return (
    <label
      className={`flex items-start gap-3 rounded-xl p-4 transition ${
        disabled
          ? "cursor-not-allowed bg-emerald-50/70 dark:bg-emerald-400/10"
          : `cursor-pointer hover:bg-emerald-50/40 dark:hover:bg-emerald-400/5 ${checked ? "bg-emerald-50/70 dark:bg-emerald-400/10" : "bg-neutral-50 dark:bg-neutral-950/40"}`
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-emerald-700 disabled:cursor-not-allowed"
      />
      <span className="text-[13px] leading-snug text-neutral-700 dark:text-neutral-300">
        I have read and agree to the{" "}
        <a href={PARTNER_AGREEMENT_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLS}>Trydood Partner Agreement</a>{" "}
        and all associated{" "}
        <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLS}>terms and conditions</a>.
      </span>
    </label>
  );
}

const pretty = (v) => (v ? String(v).charAt(0) + String(v).slice(1).toLowerCase().replace(/_/g, " ") : "");

function DeedRecord({ deed, vendorAccepted }) {
  return (
    <Section
      title="Deed accepted"
      description={vendorAccepted ? "The vendor accepted it in the vendor panel." : "Recorded offline by an admin."}
      badge={<StatusBadge tone="ok" icon={CheckCircle2}>Accepted</StatusBadge>}
    >
      <div className="grid gap-4 border-t border-neutral-100 pt-4 sm:grid-cols-2 dark:border-white/5">
        <KeyValue label="Accepted by" value={pretty(deed.acceptedByType)} fallback="Unknown" />
        <KeyValue label="Mode" value={pretty(deed.mode)} fallback="Not recorded" />
        <KeyValue
          label="Accepted on"
          value={deed.isLegacy ? "Legacy record" : deed.acceptedAt ? new Date(deed.acceptedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""}
        />
        <KeyValue label="Deed version" value={deed.isLegacy ? "" : deed.version} />
        {deed.proofUrl && (
          <KeyValue
            label="Signed copy"
            value={
              <a href={deed.proofUrl} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 ${LINK_CLS}`}>
                Open <ExternalLink size={13} aria-hidden="true" />
              </a>
            }
          />
        )}
        {deed.note && (
          <div className="sm:col-span-2">
            <KeyValue label="Note" value={deed.note} />
          </div>
        )}
      </div>
    </Section>
  );
}

// "Accept & continue" for the vendor. The admin can't use the vendor's
// accept-partnership (isVendor only), so this is the offline record —
// PUT /brands/admin/:brandId/deed (#25g), which needs the signed copy + a
// note (422 DEED_PROOF_REQUIRED without). Those are asked in a popup on
// click, so the screen itself stays like the vendor's.
function DeedAcceptDialog({ busy, error, onCancel, onSubmit }) {
  const [file, setFile] = useState(null);
  const [note, setNote] = useState("");
  const fileError =
    file && file.size > DOCUMENT_RULES.maxSizeBytes ? "Max 5 MB." : file && !DOCUMENT_RULES.types.test(file.type) ? "PDF, JPG or PNG only." : "";
  const noteLen = note.trim().length;
  const noteOk = noteLen >= DEED_NOTE.min && noteLen <= DEED_NOTE.max;
  const ready = file && !fileError && noteOk;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-neutral-950/40 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="deed-accept-title"
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-white/10 dark:bg-neutral-900"
      >
        <header className="flex flex-col gap-1 border-b border-neutral-200/70 px-5 py-4 dark:border-white/5">
          <h2 id="deed-accept-title" className="m-0 text-[16px] font-semibold text-neutral-900 dark:text-neutral-50">Accept the deed for the vendor</h2>
          <p className="m-0 text-[13px] leading-relaxed text-neutral-500 dark:text-neutral-400">
            Attach the copy the vendor signed and a short note. It's saved as an offline acceptance, and the vendor confirms it on their next login.
          </p>
        </header>
        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-neutral-700 dark:text-neutral-300">Signed deed copy</span>
            <FileDrop file={file} onPick={setFile} accept={DOCUMENT_RULES.accept} label="Choose the signed copy" hint="PDF or a clear photo · max 5 MB" disabled={busy} />
            {fileError && <span className="text-[12px] font-medium text-red-600 dark:text-red-400">{fileError}</span>}
          </div>
          <Field label="Note" hint="Who signed it, and where the original is kept" error={note && !noteOk ? `${DEED_NOTE.min}–${DEED_NOTE.max} characters` : ""}>
            <textarea
              className={`${inputCls} h-20 py-2`}
              value={note}
              maxLength={DEED_NOTE.max}
              disabled={busy}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Signed by the owner at the Pune office, original filed"
            />
          </Field>
          {error && <Note tone="error">{error}</Note>}
        </div>
        <footer className="flex items-center justify-end gap-2 border-t border-neutral-200/70 px-5 py-3 dark:border-white/5">
          <SecondaryButton disabled={busy} onClick={onCancel}>Cancel</SecondaryButton>
          <PrimaryButton busy={busy} disabled={!ready} onClick={() => onSubmit({ file, note: note.trim() })}>
            {!busy && <Check size={15} />}
            {busy ? "Processing…" : "Accept & continue"}
          </PrimaryButton>
        </footer>
      </div>
    </div>,
    document.body
  );
}

export function DeedScreen({ brandId, status, eyebrow, onAdvance, onBack }) {
  const deed = status.deed;
  const accepted = Boolean(deed?.accepted);
  const vendorAccepted = accepted && deed?.acceptedByType !== "ADMIN";
  const [agreed, setAgreed] = useState(accepted);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { run, busy, error, setError } = useStepAction(onAdvance);
  const openDialog = () => {
    setError("");
    setDialogOpen(true);
  };
  const closeDialog = useCallback(() => setDialogOpen(false), []);
  const accept = async (proof) => {
    const res = await run("accept", () => recordOfflineDeed(brandId, proof));
    if (res) setDialogOpen(false);
  };
  const deedBlock = (
    <div className="flex flex-col gap-3">
      <DeedDocument />
      <DeedAgreeCheckbox checked={accepted || agreed} disabled={accepted} onChange={setAgreed} />
    </div>
  );

  return (
    <ScreenShell
      eyebrow={eyebrow}
      title="Partnership deed"
      intro={
        accepted
          ? vendorAccepted
            ? "The vendor accepted the deed in the vendor panel."
            : "The deed was recorded offline by an admin."
          : "Review and accept to continue. Accepting for the vendor needs the copy they signed."
      }
      footer={
        <StepFooter
          onBack={onBack}
          primary={
            <PrimaryButton disabled={accepted || !agreed} onClick={openDialog}>
              {accepted ? <Lock size={15} /> : <Check size={15} />}
              Accept &amp; continue
            </PrimaryButton>
          }
        />
      }
    >
      {dialogOpen && <DeedAcceptDialog busy={busy === "accept"} error={error} onCancel={closeDialog} onSubmit={accept} />}
      {/* The deed as the vendor sees it; once accepted, its record on the right (stacked on small screens). */}
      {accepted ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {deedBlock}
          <div className="flex flex-col gap-3">
            <DeedRecord deed={deed} vendorAccepted={vendorAccepted} />
            {deed?.requiresDeedConfirmation && <Note tone="info">Waiting for the vendor to confirm this offline deed on their next login.</Note>}
          </div>
        </div>
      ) : (
        deedBlock
      )}
    </ScreenShell>
  );
}

/* ---- 11 · SUBSCRIBE_PLAN (billing address, then plan) ------------- */
const EMPTY_ADDRESS = { addressLine1: "", addressLine2: "", landmark: "", city: "", district: "", state: "", zipcode: "", lat: "", lng: "" };

// Billing / suggested / GST address → form values (shapes vary: billing is
// outlet-like, the GST one is { location, district, state, pin }).
function toForm(a) {
  if (!a) return null;
  const [lng, lat] = Array.isArray(a.coordinates) ? a.coordinates : a.geo?.coordinates || [];
  return {
    addressLine1: a.addressLine1 || [a.buildingNumber, a.buildingName, a.street].filter(Boolean).join(", ") || a.location || "",
    addressLine2: a.addressLine2 || (a.addressLine1 ? "" : a.location && a.buildingNumber ? a.location : ""),
    landmark: a.landmark || "",
    city: a.city || a.district || "",
    district: a.district || "",
    state: a.state || "",
    zipcode: a.zipcode || a.pin || "",
    lat: lat ?? "",
    lng: lng ?? "",
  };
}

const planPrice = (p) => p.discountedPrice ?? p.price ?? 0;

// Loads the billing address + plans, then mounts the form. Either load may
// fail without blocking the screen: no prefill / "No active plans found".
export function SubscribePlanScreen(props) {
  const billingQuery = useBillingAddress(props.brandId);
  const plansQuery = usePlans();
  const billing = billingQuery.data ? payload(billingQuery.data) : null;
  const plans = useMemo(() => {
    const p = plansQuery.data;
    const raw = p?.data?.data ?? p?.data?.plans ?? p?.data ?? p ?? [];
    return (Array.isArray(raw) ? raw : []).filter((x) => x.isActive !== false);
  }, [plansQuery.data]);

  if (billingQuery.isPending || plansQuery.isPending) {
    return (
      <ScreenShell eyebrow={props.eyebrow} title="Plan & billing">
        <Loader variant="inline" label="Loading billing address and plans…" />
      </ScreenShell>
    );
  }
  return <SubscribePlanForm {...props} billing={billing} plans={plans} />;
}

function SubscribePlanForm({ brandId, eyebrow, onAdvance, onBack, billing, plans, isCurrent = true }) {
  // A back-edit (the vendor is already past SUBSCRIBE_PLAN) means a plan is
  // live: only the billing address is editable here; a second grant would
  // stack another plan, so plan changes stay on the Subscriptions page.
  const planDone = !isCurrent;
  // Prefilled once, on mount — a later billing refetch (e.g. after saving
  // it) must not overwrite what the admin has typed.
  const [form, setForm] = useState(() => toForm(billing?.billingAddress) || toForm(billing?.suggestedAddress) || EMPTY_ADDRESS);
  const [sameAsGst, setSameAsGst] = useState(false);
  const [savedBilling, setSavedBilling] = useState(() => Boolean(billing?.billingAddress));
  const [planId, setPlanId] = useState("");
  const [mode, setMode] = useState("FREE");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingError, setBillingError] = useState("");
  const { run, busy, error } = useStepAction(onAdvance);

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setSavedBilling(false);
  };
  const toggleGst = (checked) => {
    setSameAsGst(checked);
    if (checked && billing?.gstAddress) setForm((f) => ({ ...f, ...toForm(billing.gstAddress), lat: f.lat, lng: f.lng }));
    setSavedBilling(false);
  };

  const lat = Number(form.lat);
  const lng = Number(form.lng);
  const coordsOk = form.lat !== "" && form.lng !== "" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const billingValid = form.addressLine1.trim() && form.city.trim() && form.state && PIN_RE.test(form.zipcode) && coordsOk;

  const saveBilling = async () => {
    setBillingBusy(true);
    setBillingError("");
    try {
      await saveBillingAddress(brandId, {
        addressLine1: form.addressLine1.trim(),
        ...(form.addressLine2.trim() ? { addressLine2: form.addressLine2.trim() } : {}),
        ...(form.landmark.trim() ? { landmark: form.landmark.trim() } : {}),
        city: form.city.trim(),
        ...(form.district.trim() ? { district: form.district.trim() } : {}),
        state: form.state,
        zipcode: form.zipcode,
        country: "india",
        coordinates: [lng, lat], // [longitude, latitude]
      });
      setSavedBilling(true);
    } catch (err) {
      setBillingError(errorText(err));
    } finally {
      setBillingBusy(false);
    }
  };

  const offline = mode !== "FREE";
  const noteLen = note.trim().length;
  const noteOk = noteLen >= GRANT_RULES.noteMin && noteLen <= GRANT_RULES.noteMax;
  const amountOk = amount !== "" && Number(amount) >= 0;
  const referenceOk = reference.trim().length <= GRANT_RULES.referenceMax;
  const grantReady = savedBilling && planId && noteOk && (!offline || (amountOk && referenceOk));
  const grant = () =>
    run("grant", () =>
      grantPlan({
        brandId,
        subscriptionId: planId,
        note: note.trim(),
        ...(offline
          ? {
              paymentMode: mode,
              collectedAmount: Number(amount),
              ...(reference.trim() ? { referenceNumber: reference.trim() } : {}),
            }
          : { paymentMode: "FREE" }),
      })
    );

  return (
    <ScreenShell
      eyebrow={eyebrow}
      title="Choose the plan"
      intro={
        planDone
          ? "A plan is already granted. You can still correct the billing address — it goes on every invoice and statement."
          : "First confirm the billing address — it goes on every invoice and statement. Then grant a plan."
      }
      error={error}
      footer={
        <StepFooter
          onBack={onBack}
          primary={planDone ? null : <PrimaryButton busy={busy === "grant"} disabled={!grantReady} onClick={grant}>Grant plan & continue</PrimaryButton>}
        />
      }
    >
      {/* 1 · Billing address */}
      <Section
        number={1}
        title="Billing address"
        description="Printed on every invoice and statement."
        badge={savedBilling ? <StatusBadge tone="ok" icon={CheckCircle2}>Saved</StatusBadge> : <StatusBadge tone="warn">Required before the plan</StatusBadge>}
      >
        {billing?.gstAddress && (
          <label className="flex items-center gap-2 text-[14px]">
            <input type="checkbox" checked={sameAsGst} onChange={(e) => toggleGst(e.target.checked)} className="h-4 w-4 accent-emerald-700" />
            Same as GST address
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Address line 1"><input className={inputCls} value={form.addressLine1} onChange={set("addressLine1")} /></Field></div>
          <Field label="Area / address line 2" optional><input className={inputCls} value={form.addressLine2} onChange={set("addressLine2")} /></Field>
          <Field label="Landmark" optional><input className={inputCls} value={form.landmark} onChange={set("landmark")} /></Field>
          <Field label="City"><input className={inputCls} value={form.city} onChange={set("city")} /></Field>
          <Field label="District" optional><input className={inputCls} value={form.district} onChange={set("district")} /></Field>
          <Field label="State">
            <select className={inputCls} value={form.state} onChange={set("state")}>
              <option value="">Select state</option>
              {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="PIN code" error={form.zipcode && !PIN_RE.test(form.zipcode) ? "6 digits" : ""}>
            <input className={inputCls} inputMode="numeric" maxLength={6} value={form.zipcode} onChange={set("zipcode")} />
          </Field>
          <Field label="Latitude" hint="From Google Maps (right-click the place → copy coordinates)"><input className={inputCls} value={form.lat} onChange={set("lat")} placeholder="e.g. 19.0596" /></Field>
          <Field label="Longitude" hint="Sent as coordinates [longitude, latitude]"><input className={inputCls} value={form.lng} onChange={set("lng")} placeholder="e.g. 72.8295" /></Field>
        </div>
        {billing?.gstin && (
          <Note tone="info">GSTIN {billing.gstin}{billing.gstStateCode ? ` (state ${billing.gstStateCode})` : ""} — the billing address must be in the same state.</Note>
        )}
        {billingError && <Note tone="error">{billingError}</Note>}
        <div>
          <PrimaryButton tone="dark" busy={billingBusy} disabled={!billingValid || savedBilling} onClick={saveBilling}>
            {savedBilling ? <><Check size={15} /> Billing address saved</> : "Save billing address"}
          </PrimaryButton>
        </div>
      </Section>

      {/* 2 · Plan */}
      {planDone ? (
        <Note tone="ok">The plan is granted. To change or extend it, use the brand's Subscriptions page.</Note>
      ) : (
      <Section
        number={2}
        title="Plan"
        dimmed={!savedBilling}
        description={savedBilling ? "Pick the plan and how it was paid." : "Save the billing address first."}
        badge={!savedBilling ? <StatusBadge tone="muted" icon={Lock}>Locked</StatusBadge> : planId ? <StatusBadge tone="ok">Plan picked</StatusBadge> : null}
      >
        {!plans.length ? (
          <p className="m-0 text-[14px] text-neutral-500">No active plans found.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {plans.map((p) => (
              <RadioCard
                key={p._id || p.id}
                name="plan"
                disabled={!savedBilling}
                checked={planId === (p._id || p.id)}
                onChange={() => setPlanId(p._id || p.id)}
                title={p.name}
                description={`₹${Number(planPrice(p)).toLocaleString("en-IN")}${p.durationLabel ? ` / ${p.durationLabel}` : p.durationValue ? ` / ${p.durationValue} ${String(p.durationUnit || "").toLowerCase()}` : ""}`}
              />
            ))}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Payment">
            <select className={inputCls} value={mode} onChange={(e) => setMode(e.target.value)} disabled={!savedBilling}>
              {GRANT_PAYMENT_MODES.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </Field>
          {offline && (
            <>
              <Field label="Amount collected (₹)" error={amount !== "" && !amountOk ? "₹0 or more" : ""}>
                <input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} />
              </Field>
              <Field label="Reference number" optional hint="UTR, cheque number or receipt" error={!referenceOk ? `Up to ${GRANT_RULES.referenceMax} characters` : ""}>
                <input className={inputCls} value={reference} maxLength={GRANT_RULES.referenceMax} onChange={(e) => setReference(e.target.value)} />
              </Field>
            </>
          )}
          <div className="sm:col-span-2">
            <Field label="Note" hint={`Recorded with the grant · ${GRANT_RULES.noteMin}–${GRANT_RULES.noteMax} characters`} error={note && !noteOk ? `${GRANT_RULES.noteMin}–${GRANT_RULES.noteMax} characters` : ""}>
              <input className={inputCls} value={note} maxLength={GRANT_RULES.noteMax} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Onboarded by sales team, first year free" disabled={!savedBilling} />
            </Field>
          </div>
        </div>
      </Section>
      )}
    </ScreenShell>
  );
}
