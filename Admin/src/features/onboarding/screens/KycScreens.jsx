import { useState } from "react";
import { FileText, CheckCircle2, XCircle, Loader2, ExternalLink, Trash2, RefreshCw, Plus } from "lucide-react";
import { ScreenShell, StepFooter, PrimaryButton, SecondaryButton, Field, Note, KeyValue, RadioCard, Section, StatusBadge, ChoiceChip, FileDrop, tileCls, inputCls } from "../ui";
import { useStepAction } from "../useStepAction";
import { useKycDocuments } from "../queries/onboardingQueries";
import {
  addKycDocument,
  updateKycDocument,
  deleteKycDocument,
  reviewKycDocument,
  continueOnboarding,
  skipOnboardingScreen,
  verifyPan,
  savePan,
  verifyGst,
  saveGst,
  verifyBank,
  saveBank,
  saveOwnerPan,
  saveOwnerIdDocument,
} from "../services/onboardingApi";
import {
  DOC_TYPE_LABELS,
  DOCUMENT_RULES,
  OWNER_ID_TYPES,
  BANK_ACCOUNT_TYPES,
  PAN_RE,
  GST_RE,
  IFSC_RE,
  ACCOUNT_RE,
  docTypeLabel,
  entityLabel,
  errorText,
} from "../onboardingFlow";
import Loader from "../../../components/common/Loader";

const payload = (res) => res?.data ?? res ?? {};

/** Client-side file check (the server checks again). "" when fine. */
function fileProblem(file) {
  if (!file) return "Choose a file.";
  if (file.size > DOCUMENT_RULES.maxSizeBytes) return "Max 5 MB per file.";
  if (!DOCUMENT_RULES.types.test(file.type)) return "PDF, JPG or PNG only.";
  return "";
}

/* ---- KYC_DOCUMENTS ------------------------------------------------- */
// A list of business documents (up to `limit`), each with a title, an
// optional docType (from the category's hints) and a file. ≥1 → continue;
// none → skip. The admin can also accept / reject each one.
const REVIEW_BADGE = {
  ACCEPTED: { tone: "ok", label: "Accepted" },
  REJECTED: { tone: "error", label: "Rejected" },
  UPLOADED: { tone: "info", label: "Waiting for review" },
};

// Small action button used on the document rows.
const rowBtn =
  "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50";

/** A field + its verify button, the button lined up with the input. */
function VerifyRow({ children, button }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
      {children}
      <div className="sm:mt-[26px]">{button}</div>
    </div>
  );
}

// Uploads, replaces, deletes and reviews are writes under /brands, so the
// list refreshes itself afterwards (shared interceptor).
function DocumentRow({ brandId, doc }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  const act = async (key, fn) => {
    setBusy(key);
    setError("");
    try {
      await fn();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const replace = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const problem = fileProblem(file);
    if (problem) return setError(problem);
    act("replace", () => updateKycDocument(brandId, doc._id, { file }));
  };
  const remove = () => {
    if (window.confirm(`Delete “${doc.title}”?`)) act("delete", () => deleteKycDocument(brandId, doc._id));
  };
  const review = async (value) => {
    if (value === "REJECTED" && !reason.trim()) return setError("A reason is required to reject.");
    const ok = await act(value, () => reviewKycDocument(doc._id, value === "REJECTED" ? { status: value, reason: reason.trim() } : { status: value }));
    if (ok) {
      setRejecting(false);
      setReason("");
    }
  };

  const badge = REVIEW_BADGE[doc.status] || REVIEW_BADGE.UPLOADED;

  return (
    <li className={`${tileCls} flex flex-col gap-3 p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-400/10 dark:text-sky-300">
            <FileText size={18} />
          </span>
          <div className="min-w-0">
            <p className="m-0 truncate text-[14.5px] font-semibold text-neutral-900 dark:text-neutral-50">{doc.title}</p>
            <p className="m-0 mt-0.5 truncate text-[12.5px] text-neutral-500 dark:text-neutral-400">
              {[docTypeLabel(doc.docType), doc.file?.originalName, doc.uploadedByType ? `by ${doc.uploadedByType.toLowerCase()}` : ""].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
      </div>
      {doc.status === "REJECTED" && doc.reason && <Note tone="error">Rejected: {doc.reason}</Note>}

      <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-100 pt-3 dark:border-white/5">
        {doc.fileUrl && (
          <a href={doc.fileUrl} target="_blank" rel="noreferrer" className={`${rowBtn} text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-400/10`}>
            <ExternalLink size={13} /> Open
          </a>
        )}
        <label className={`${rowBtn} cursor-pointer text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800`}>
          {busy === "replace" ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Replace
          <input type="file" accept={DOCUMENT_RULES.accept} onChange={replace} className="sr-only" disabled={Boolean(busy)} />
        </label>
        <button type="button" onClick={remove} disabled={Boolean(busy)} className={`${rowBtn} text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/10`}>
          {busy === "delete" ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Delete
        </button>
        <span className="flex-1" />
        {doc.status !== "ACCEPTED" && (
          <button type="button" onClick={() => review("ACCEPTED")} disabled={Boolean(busy)} className={`${rowBtn} bg-emerald-50 font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-400/10 dark:text-emerald-300`}>
            {busy === "ACCEPTED" ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Accept
          </button>
        )}
        {doc.status !== "REJECTED" && !rejecting && (
          <button type="button" onClick={() => setRejecting(true)} disabled={Boolean(busy)} className={`${rowBtn} bg-red-50 font-semibold text-red-700 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-300`}>
            <XCircle size={13} /> Reject
          </button>
        )}
      </div>
      {rejecting && (
        <div className="flex flex-wrap items-center gap-2">
          <input className={`${inputCls} min-w-0 flex-1`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, e.g. Photo is not clear" autoFocus />
          <SecondaryButton onClick={() => setRejecting(false)}>Cancel</SecondaryButton>
          <PrimaryButton tone="dark" busy={busy === "REJECTED"} onClick={() => review("REJECTED")}>Reject</PrimaryButton>
        </div>
      )}
      {error && <Note tone="error">{error}</Note>}
    </li>
  );
}

function AddDocumentForm({ brandId, hints }) {
  // docType = a hint code, or "" for a custom title (stored as OTHER).
  const [docType, setDocType] = useState(hints[0] || "");
  const [title, setTitle] = useState(hints[0] ? docTypeLabel(hints[0]) : "");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const titleLen = title.trim().length;
  const titleOk = titleLen >= DOCUMENT_RULES.minTitle && titleLen <= DOCUMENT_RULES.maxTitle;

  const pickType = (code) => {
    setDocType(code);
    setTitle(code ? docTypeLabel(code) : "");
  };
  const add = async () => {
    const problem = fileProblem(file);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      await addKycDocument(brandId, { file, title: title.trim(), docType: docType || undefined });
      setFile(null);
      pickType("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section dashed title="Add a document" description="Pick a suggested type or write your own title, then choose the file.">
      <div className="flex flex-wrap gap-2">
        {hints.map((code) => (
          <ChoiceChip key={code} active={docType === code} onClick={() => pickType(code)}>
            {docTypeLabel(code)}
          </ChoiceChip>
        ))}
        <ChoiceChip active={!docType} onClick={() => pickType("")}>
          Something else
        </ChoiceChip>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" hint={`${DOCUMENT_RULES.minTitle}–${DOCUMENT_RULES.maxTitle} characters`} error={title && !titleOk ? `${DOCUMENT_RULES.minTitle}–${DOCUMENT_RULES.maxTitle} characters` : ""}>
          <input className={inputCls} value={title} maxLength={DOCUMENT_RULES.maxTitle} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. GST certificate" />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13.5px] font-semibold text-neutral-800 dark:text-neutral-200">File</span>
          <FileDrop file={file} onPick={setFile} accept={DOCUMENT_RULES.accept} label="Choose the document" hint="PDF, JPG or PNG · max 5 MB" />
        </div>
      </div>
      {error && <Note tone="error">{error}</Note>}
      <div>
        <PrimaryButton tone="dark" busy={busy} disabled={!titleOk || !file} onClick={add}>
          {!busy && <Plus size={15} />} Upload document
        </PrimaryButton>
      </div>
    </Section>
  );
}

// Skip / continue move the vendor's screen, so they're offered only on the
// vendor's CURRENT screen; on a back-edit each upload / replace / delete
// already saves by itself.
export function KycDocumentsScreen({ brandId, brand, eyebrow, onAdvance, onBack, isCurrent = true }) {
  // A failed load just shows an empty list (no error).
  const { data: docsRes, isPending: loading } = useKycDocuments(brandId);
  const docsData = docsRes ? payload(docsRes) : {};
  const docs = (docsData.documents || []).filter((d) => d.purpose !== "OWNER_ID");
  const hints = (docsData.hints || []).filter((h) => DOC_TYPE_LABELS[h] && h !== "OTHER");
  const limit = docsData.limit ?? 10;
  const { run, busy, error } = useStepAction(onAdvance);
  const isFood = /food|cafe|restaurant|bakery|sweet/i.test(`${brand?.category?.name || ""} ${brand?.categoryName || ""}`);

  return (
    <ScreenShell
      eyebrow={eyebrow}
      title="Business documents"
      intro={
        isCurrent
          ? "Licences or shop proof help the verification team approve faster. This step can be skipped and filled later."
          : "Each upload, replace or delete saves straight away."
      }
      error={error}
      footer={
        <StepFooter
          onBack={onBack}
          onSkip={isCurrent ? () => run("skip", () => skipOnboardingScreen(brandId, "KYC_DOCUMENTS")) : undefined}
          skipBusy={busy === "skip"}
          primary={
            isCurrent ? (
              <PrimaryButton busy={busy === "continue"} disabled={!docs.length} onClick={() => run("continue", () => continueOnboarding(brandId))}>Continue</PrimaryButton>
            ) : null
          }
        />
      }
    >
      {loading ? (
        <Loader variant="inline" label="Loading documents…" />
      ) : (
        <>
          {docs.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {docs.map((d) => <DocumentRow key={d._id} brandId={brandId} doc={d} />)}
            </ul>
          )}
          {docs.length < limit ? <AddDocumentForm brandId={brandId} hints={hints} /> : <Note tone="muted">The limit of {limit} documents is reached.</Note>}
        </>
      )}
      <Note tone="muted">PDF works best. JPG or PNG must be clear (at least 800 px on the short side). Up to 5 MB each.</Note>
      {isFood && <Note tone="warn">Food businesses are required by law to hold an FSSAI registration. Onboarding can continue without it, but add it soon.</Note>}
    </ScreenShell>
  );
}

/* ---- Shared verify-then-save pattern (PAN / GST / bank) ------------ */
// verify-* is paid: only on an explicit press, never retried automatically.
// `verifyErrorInfo` keeps the ApiError for its details (PAN_NOT_IN_GSTIN …).
function useVerify() {
  const [result, setResult] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [errorInfo, setErrorInfo] = useState(null);
  const verify = async (fn) => {
    setVerifying(true);
    setErrorInfo(null);
    setResult(null);
    try {
      setResult(payload(await fn()));
    } catch (err) {
      setErrorInfo(err);
    } finally {
      setVerifying(false);
    }
  };
  return {
    result,
    verifying,
    verifyError: errorInfo ? errorText(errorInfo) : "",
    verifyErrorInfo: errorInfo,
    verify,
    reset: () => setResult(null),
  };
}

/** details.<key> of whichever error carries `code` (verify or save). */
const detailOf = (code, key, ...errors) => errors.find((e) => e?.code === code && e.details?.[key])?.details[key] || null;

/** Result box under a verify button. */
function VerifyResult({ result, children }) {
  if (!result) return null;
  return (
    <Section
      title={result.isVerified ? "Verified" : "Not verified"}
      description={[result.message, result.reused ? "Reused an earlier check, no charge" : ""].filter(Boolean).join(" · ") || undefined}
      badge={
        result.isVerified ? (
          <StatusBadge tone="ok" icon={CheckCircle2}>Ready to save</StatusBadge>
        ) : (
          <StatusBadge tone="warn" icon={XCircle}>Check the number</StatusBadge>
        )
      }
    >
      <div className="grid gap-4 border-t border-neutral-100 pt-4 sm:grid-cols-2 dark:border-white/5">{children}</div>
    </Section>
  );
}

const PAID_NOTE = "Each check is a paid provider call — verify once, after the number is final.";

/** The form and its verify button on the left, the check's answer on the
 *  right (stacked on small screens). `right` is empty until a check ran. */
function VerifySplit({ left, right, emptyText }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="flex flex-col gap-4">{left}</div>
      <div className="flex flex-col gap-3">{right || <Section dashed title="Not verified yet" description={emptyText} />}</div>
    </div>
  );
}

/** A verify button with the paid-check note under it. */
function VerifyAction({ button, note = PAID_NOTE }) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      {button}
      <span className="text-[12.5px] text-neutral-500 dark:text-neutral-400">{note}</span>
    </div>
  );
}

/* ---- GST_VERIFICATION (GST path) ---------------------------------- */
export function GstScreen({ brandId, eyebrow, onAdvance, onBack, isCurrent = true }) {
  const [gst, setGst] = useState("");
  const { result, verifying, verifyError, verifyErrorInfo, verify, reset } = useVerify();
  const { run, busy, error, errorInfo } = useStepAction(onAdvance);
  const valid = GST_RE.test(gst);
  const addr = result?.addressOnRecord || result?.details?.address;
  const addrText = typeof addr === "string" ? addr : addr ? [addr.location, addr.city, addr.state, addr.pin].filter(Boolean).join(", ") : "";
  // verify-gst / add-gst-details: the GSTIN isn't the brand's saved PAN (no charge).
  const panOnBrand = detailOf("PAN_NOT_IN_GSTIN", "panOnBrand", verifyErrorInfo, errorInfo);

  return (
    <ScreenShell
      eyebrow={eyebrow}
      title="Verify the GST number"
      intro="The GSTIN fills the legal name and decides the tax on Trydood invoices."
      error={error || verifyError}
      footer={
        <StepFooter
          onBack={onBack}
          primary={
            <PrimaryButton busy={busy === "save"} disabled={!result?.isVerified || !result?.verificationId} onClick={() => run("save", () => saveGst(brandId, result.verificationId))}>
              {isCurrent ? "Save & continue" : "Save GSTIN"}
            </PrimaryButton>
          }
        />
      }
    >
      {panOnBrand && <Note tone="warn">The brand's saved PAN is {panOnBrand} — the GSTIN must contain it.</Note>}
      <VerifyRow button={<PrimaryButton tone="dark" busy={verifying} disabled={!valid} onClick={() => verify(() => verifyGst(brandId, gst))}>Verify GST</PrimaryButton>}>
        <Field label="GSTIN" error={gst && !valid ? "15-character GSTIN, e.g. 27AABCM1234K1Z5" : ""}>
          <input className={`${inputCls} font-mono uppercase tracking-wider`} value={gst} maxLength={15} onChange={(e) => { setGst(e.target.value.toUpperCase().trim()); reset(); }} placeholder="27AABCM1234K1Z5" />
        </Field>
      </VerifyRow>
      <VerifyResult result={result}>
        <KeyValue label="Legal name" value={result?.nameOnRecord || result?.details?.legalName} />
        <KeyValue label="Trade name" value={result?.details?.tradeName} />
        <KeyValue label="Constitution" value={result?.constitution} />
        <KeyValue label="Suggested business type" value={entityLabel(result?.suggestedEntity)} />
        <KeyValue label="GST status" value={result?.isActive === false ? "Inactive" : result?.isActive ? "Active" : ""} />
        <KeyValue label="State code" value={result?.gstStateCode || (gst ? gst.slice(0, 2) : "")} />
        <div className="sm:col-span-2"><KeyValue label="Registered address" value={addrText} /></div>
      </VerifyResult>
      <Note tone="muted">{PAID_NOTE} The PAN on the next step must be the one inside this GSTIN.</Note>
    </ScreenShell>
  );
}

/* ---- PAN_VERIFICATION (GST / NO_GST paths) ------------------------ */
export function PanScreen({ brandId, status, eyebrow, onAdvance, onBack, isCurrent = true }) {
  const [pan, setPan] = useState("");
  const { result, verifying, verifyError, verifyErrorInfo, verify, reset } = useVerify();
  const { run, busy, error, errorInfo } = useStepAction(onAdvance);
  const valid = PAN_RE.test(pan);
  const gstPath = status.kycPath === "GST";
  // GST path: the PAN must be the one inside the GSTIN (verify-pan refuses
  // before the paid call; add-pan-details too) → details.panFromGstin.
  const panFromGstin = detailOf("PAN_NOT_IN_GSTIN", "panFromGstin", verifyErrorInfo, errorInfo);

  return (
    <ScreenShell
      eyebrow={eyebrow}
      title="Verify the PAN"
      intro={gstPath ? "Use the PAN inside the GSTIN (characters 3–12)." : "The business PAN, checked with the income-tax records. It fills the legal name."}
      error={error || verifyError}
      footer={
        <StepFooter
          onBack={onBack}
          primary={
            <PrimaryButton busy={busy === "save"} disabled={!result?.isVerified || !result?.verificationId} onClick={() => run("save", () => savePan(brandId, result.verificationId))}>
              {isCurrent ? "Save & continue" : "Save PAN"}
            </PrimaryButton>
          }
        />
      }
    >
      {panFromGstin && (
        <Note tone="warn">
          The PAN inside the GSTIN is <span className="font-mono font-semibold">{panFromGstin}</span>.{" "}
          {pan !== panFromGstin && (
            <button type="button" className="font-semibold underline" onClick={() => { setPan(panFromGstin); reset(); }}>
              Use it
            </button>
          )}
        </Note>
      )}
      <VerifySplit
        emptyText="Enter the PAN, then verify. The result shows here."
        left={
          <>
            <Field label="PAN number" error={pan && !valid ? "Format: ABCDE1234F" : ""}>
              <input className={`${inputCls} font-mono uppercase tracking-wider`} value={pan} maxLength={10} onChange={(e) => { setPan(e.target.value.toUpperCase().trim()); reset(); }} placeholder="ABCDE1234F" />
            </Field>
            <VerifyAction
              button={<PrimaryButton tone="dark" busy={verifying} disabled={!valid} onClick={() => verify(() => verifyPan(brandId, pan))}>Verify PAN</PrimaryButton>}
              note={`${PAID_NOTE} A PAN already used by another brand stops with a clear message.`}
            />
          </>
        }
        right={
          result && (
            <VerifyResult result={result}>
              <KeyValue label="Name on PAN" value={result?.nameOnRecord} />
              <KeyValue label="PAN type" value={result?.panType} />
              <KeyValue label="Suggested business type" value={entityLabel(result?.suggestedEntity)} />
            </VerifyResult>
          )
        }
      />
    </ScreenShell>
  );
}

/* ---- OWNER_VERIFICATION (not-registered path) --------------------- */
// The owner's personal PAN (verify, then save) or an ID document upload.
// The owner's ID document is reviewed (accept / reject) only on the brand's
// detail page (Q5); this screen just shows where that review stands.
const OWNER_ID_STATUS = {
  UPLOADED: { tone: "info", text: "Uploaded — waiting for review on the brand page." },
  ACCEPTED: { tone: "ok", text: "Accepted by the verification team." },
  REJECTED: { tone: "error", text: "Rejected" },
};

function OwnerIdStatus({ brandId }) {
  const { data } = useKycDocuments(brandId);
  const doc = (payload(data).documents || []).find((d) => d.purpose === "OWNER_ID");
  if (!doc) return null;
  const s = OWNER_ID_STATUS[doc.status] || OWNER_ID_STATUS.UPLOADED;
  return (
    <Note tone={s.tone}>
      Owner ID ({OWNER_ID_TYPES.find((t) => t.value === doc.idType)?.label || doc.title || "document"}): {s.text}
      {doc.status === "REJECTED" && doc.reason ? ` — ${doc.reason}. Upload a new one below.` : ""}
      {doc.fileUrl ? (
        <>
          {" "}
          <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="font-semibold underline">Open</a>
        </>
      ) : null}
    </Note>
  );
}

export function OwnerVerificationScreen({ brandId, status, eyebrow, onAdvance, onBack, isCurrent = true }) {
  const [method, setMethod] = useState(status.items.ownerVerificationMethod || "PAN");
  const [pan, setPan] = useState("");
  const [idType, setIdType] = useState(OWNER_ID_TYPES[0].value);
  const [file, setFile] = useState(null);
  const { result, verifying, verifyError, verify, reset } = useVerify();
  const { run, busy, error } = useStepAction(onAdvance);
  const panValid = PAN_RE.test(pan);
  const fileError = file ? fileProblem(file) : "";

  const save = () =>
    method === "PAN"
      ? run("save", () => saveOwnerPan(brandId, result.verificationId))
      : run("save", () => saveOwnerIdDocument(brandId, { idType, file }));
  const ready = method === "PAN" ? Boolean(result?.isVerified && result?.verificationId) : Boolean(file && !fileError);

  return (
    <ScreenShell
      eyebrow={eyebrow}
      title="Verify the owner"
      intro="Not registered is fine — we only need to know who runs the shop. The owner's name becomes the legal name."
      error={error || verifyError}
      footer={<StepFooter onBack={onBack} primary={<PrimaryButton busy={busy === "save"} disabled={!ready} onClick={save}>{isCurrent ? "Save & continue" : "Save & replace"}</PrimaryButton>} />}
    >
      {status.items.ownerVerification === "PROVIDED" && (
        <Note tone="ok">Already verified by {String(status.items.ownerVerificationMethod || "").replace("_", " ").toLowerCase() || "the owner"}. Saving again replaces it.</Note>
      )}
      {status.items.ownerVerificationMethod === "ID_DOCUMENT" && <OwnerIdStatus brandId={brandId} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <RadioCard name="ownerMethod" checked={method === "PAN"} onChange={() => setMethod("PAN")} title="Personal PAN" description="Checked with the income-tax records. Fastest." />
        <RadioCard name="ownerMethod" checked={method === "ID_DOCUMENT"} onChange={() => setMethod("ID_DOCUMENT")} title="Upload an ID" description="Aadhaar (masked), driving licence, passport or voter ID." />
      </div>

      {method === "PAN" ? (
        <VerifySplit
          emptyText="Enter the owner's PAN, then verify. The result shows here."
          left={
            <>
              <Field label="Owner's PAN" error={pan && !panValid ? "Format: ABCDE1234F" : ""}>
                <input className={`${inputCls} font-mono uppercase tracking-wider`} value={pan} maxLength={10} onChange={(e) => { setPan(e.target.value.toUpperCase().trim()); reset(); }} placeholder="ABCDE1234F" />
              </Field>
              <VerifyAction button={<PrimaryButton tone="dark" busy={verifying} disabled={!panValid} onClick={() => verify(() => verifyPan(brandId, pan))}>Verify PAN</PrimaryButton>} />
            </>
          }
          right={
            result && (
              <VerifyResult result={result}>
                <KeyValue label="Name on PAN" value={result?.nameOnRecord} />
                <KeyValue label="PAN type" value={result?.panType} />
              </VerifyResult>
            )
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="ID type">
            <select className={inputCls} value={idType} onChange={(e) => setIdType(e.target.value)}>
              {OWNER_ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13.5px] font-semibold text-neutral-800 dark:text-neutral-200">ID file</span>
            <FileDrop file={file} onPick={setFile} accept={DOCUMENT_RULES.accept} label="Choose the ID" hint="PDF, or a clear JPG / PNG · max 5 MB" />
            {fileError && <span className="text-[12.5px] font-medium text-red-600 dark:text-red-400">{fileError}</span>}
          </div>
          {idType === "AADHAAR" && <div className="sm:col-span-2"><Note tone="warn">Only a masked Aadhaar — just the last 4 digits visible.</Note></div>}
        </div>
      )}
    </ScreenShell>
  );
}

/* ---- BANK_VERIFICATION (skippable) -------------------------------- */
export function BankScreen({ brandId, eyebrow, onAdvance, onBack, isCurrent = true }) {
  const [account, setAccount] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [accountType, setAccountType] = useState("CURRENT");
  const { result, verifying, verifyError, verify, reset } = useVerify();
  const { run, busy, error } = useStepAction(onAdvance);
  const accountOk = ACCOUNT_RE.test(account);
  const ifscOk = IFSC_RE.test(ifsc);

  return (
    <ScreenShell
      eyebrow={eyebrow}
      title="Where should we send the money?"
      intro="We send ₹1 to check the account. Customer payments for vouchers are settled here. The name at the bank is matched with the legal name automatically."
      error={error || verifyError}
      footer={
        <StepFooter
          onBack={onBack}
          onSkip={isCurrent ? () => run("skip", () => skipOnboardingScreen(brandId, "BANK_VERIFICATION")) : undefined}
          skipBusy={busy === "skip"}
          primary={
            <PrimaryButton busy={busy === "save"} disabled={!result?.isVerified || !result?.verificationId} onClick={() => run("save", () => saveBank(brandId, { verificationId: result.verificationId, accountType }))}>
              {isCurrent ? "Save & continue" : "Save bank account"}
            </PrimaryButton>
          }
        />
      }
    >
      <VerifySplit
        emptyText="Fill the account number and IFSC, then verify. The result shows here."
        left={
          <>
            <Field label="Account number" error={account && !accountOk ? "9–18 digits" : ""}>
              <input className={`${inputCls} font-mono`} inputMode="numeric" value={account} onChange={(e) => { setAccount(e.target.value.replace(/\D/g, "")); reset(); }} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="IFSC" error={ifsc && !ifscOk ? "Format: HDFC0001234" : ""}>
                <input className={`${inputCls} font-mono uppercase`} maxLength={11} value={ifsc} onChange={(e) => { setIfsc(e.target.value.toUpperCase().trim()); reset(); }} />
              </Field>
              <Field label="Account type">
                <select className={inputCls} value={accountType} onChange={(e) => setAccountType(e.target.value)}>
                  {BANK_ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </Field>
            </div>
            <VerifyAction
              button={
                <PrimaryButton tone="dark" busy={verifying} disabled={!accountOk || !ifscOk} onClick={() => verify(() => verifyBank(brandId, { accountNumber: account, ifscCode: ifsc }))}>
                  Verify account
                </PrimaryButton>
              }
            />
          </>
        }
        right={
          result && (
            <VerifyResult result={result}>
              <KeyValue label="Name at bank" value={result?.nameOnRecord} />
              <KeyValue label="Account" value={result?.details?.maskedAccountNumber} mono />
              <KeyValue label="Bank" value={[result?.bankName, result?.branchName].filter(Boolean).join(" · ")} />
            </VerifyResult>
          )
        }
      />
      <Note tone="warn">If skipped, onboarding can still finish, but the brand can't publish vouchers until a verified bank account is added.</Note>
    </ScreenShell>
  );
}
