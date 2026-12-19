import { useState } from "react";
import { Landmark, Eye, EyeOff, ShieldCheck, Pencil, Plus, X, Check, Info, CreditCard, Receipt, UserCheck } from "lucide-react";
import { verifyPan, savePan, verifyGst, saveGst, verifyBank, saveBank, saveOwnerPan } from "../../onboarding/services/onboardingApi";
import { PAN_RE, GST_RE, IFSC_RE, ACCOUNT_RE, BANK_ACCOUNT_TYPES } from "../../onboarding/onboardingFlow";
import Loader from "../../../components/common/Loader";
import { Notice } from "../BrandAdminExtras";
import { inputClass } from "../BrandShared";
import { useBrandRaw, useStatusRaw } from "./hooks";
import { V2Card, V2Modal, ModalAlert, FormField, IconBtn, Chip, KV, Btn } from "./shared";
import { fmtDateTime, humanize, v2ErrorText } from "./util";

/* -------------------------------------------------------------------------
 * PAN / GST / bank / owner PAN in any state (admin guide §6):
 *   verify-*?brandId=  →  add-*-details?brandId= { verificationId }
 *   (owner: owner-verification { method: PAN, verificationId }).
 *  - Changes open in a modal: enter details → verify → save.
 *  - Every verify-* is a PAID provider call: it runs only on the explicit
 *    "Verify" press, with the paid note shown above it (same as the
 *    onboarding wizard). The server reuses its own answer for the same value
 *    inside the reuse window — `reused: true` is shown as "no charge".
 *  - Save sends only the verificationId (+ accountType for bank) — never
 *    provider data or isVerified. A failed check can't be saved.
 *  - The full bank account number is masked; "Show" reveals it on this
 *    block only.
 * ---------------------------------------------------------------------- */

const KINDS = {
  GST: {
    label: "GSTIN",
    noun: "GSTIN",
    icon: Receipt,
    verify: (id, v) => verifyGst(id, v.value),
    save: (id, r) => saveGst(id, r.verificationId),
    placeholder: "22AAAAA0000A1Z5",
    maxLength: 15,
    hint: "15 characters. It must be active, and its state must match the billing address state.",
  },
  PAN: {
    label: "PAN",
    noun: "PAN",
    icon: CreditCard,
    verify: (id, v) => verifyPan(id, v.value),
    save: (id, r) => savePan(id, r.verificationId),
    placeholder: "ABCDE1234F",
    maxLength: 10,
    hint: "10 characters, e.g. ABCDE1234F.",
  },
  OWNER_PAN: {
    label: "Owner PAN",
    noun: "owner PAN",
    icon: UserCheck,
    verify: (id, v) => verifyPan(id, v.value),
    save: (id, r) => saveOwnerPan(id, r.verificationId),
    placeholder: "ABCDE1234F",
    maxLength: 10,
    hint: "The owner's personal PAN — its 4th letter is P.",
  },
  BANK: {
    label: "Bank account",
    noun: "bank account",
    icon: Landmark,
    verify: (id, v) => verifyBank(id, { accountNumber: v.accountNumber, ifscCode: v.ifscCode }),
    save: (id, r, v) => saveBank(id, { verificationId: r.verificationId, accountType: v.accountType || undefined }),
  },
};

const STEPS = ["Enter details", "Verify", "Save"];

/** One message per field (null = fine). */
function fieldProblems(kind, v) {
  if (kind === "BANK") {
    return {
      accountNumber: ACCOUNT_RE.test(v.accountNumber) ? null : "Enter 9–18 digits.",
      ifscCode: IFSC_RE.test(v.ifscCode) ? null : "Enter 11 characters, e.g. HDFC0001234.",
    };
  }
  if (kind === "GST") return { value: GST_RE.test(v.value) ? null : "Enter a valid 15-character GSTIN." };
  return { value: PAN_RE.test(v.value) ? null : "Enter a valid PAN, e.g. ABCDE1234F." };
}

/** What's saved now, shown at the top of the modal. */
function onFileSummary(kind, record) {
  if (!record) return null;
  if (kind === "GST") return { main: record.gstNumber, sub: record.legalName };
  if (kind === "BANK") {
    const masked = record.maskedAccountNumber || (record.accountLast4Digits ? `•••• ${record.accountLast4Digits}` : null);
    return { main: masked, sub: [record.ifscCode, record.accountHolderName].filter(Boolean).join(" · ") };
  }
  return { main: record.pan, sub: record.fullName };
}

/* ---- Modal pieces ------------------------------------------------------ */

function Steps({ active, failed }) {
  return (
    <ol className="m-0 flex list-none items-center gap-2 p-0">
      {STEPS.map((label, i) => {
        const done = i < active;
        const current = i === active;
        const bad = current && failed;
        const dot = done
          ? "bg-emerald-600 text-white"
          : bad
            ? "bg-red-500 text-white"
            : current
              ? "border-[1.5px] border-emerald-600 text-emerald-700 dark:text-emerald-400"
              : "bg-neutral-100 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-500";
        return (
          <li key={label} className="flex flex-1 items-center gap-2 last:flex-none">
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${dot}`}>
              {done ? <Check size={12} strokeWidth={3} /> : bad ? <X size={12} strokeWidth={3} /> : i + 1}
            </span>
            <span className={`whitespace-nowrap text-[12px] font-medium ${done || current ? "text-neutral-800 dark:text-neutral-100" : "text-neutral-400"}`}>{label}</span>
            {i < STEPS.length - 1 && <span aria-hidden="true" className={`h-px min-w-4 flex-1 ${done ? "bg-emerald-500" : "bg-neutral-200 dark:bg-neutral-700"}`} />}
          </li>
        );
      })}
    </ol>
  );
}

function ResultPanel({ kind, label, result, value }) {
  const ok = Boolean(result.isVerified);
  const rows = (
    kind === "GST"
      ? [
          ["GSTIN", value.value, true],
          ["Legal name", result.nameOnRecord || result.details?.legalName],
          ["Constitution", result.constitution],
          ["GST status", result.isActive === false ? "Inactive" : result.isActive ? "Active" : null],
          ["State code", result.gstStateCode],
        ]
      : kind === "BANK"
        ? [
            ["Account number", value.accountNumber, true],
            ["IFSC", value.ifscCode, true],
            ["Name at bank", result.nameOnRecord],
            ["Bank", [result.bankName, result.branchName].filter(Boolean).join(" · ")],
          ]
        : [
            [label, value.value, true],
            ["Name on PAN", result.nameOnRecord],
            ["PAN type", result.panType ? humanize(result.panType) : null],
          ]
  ).filter(([, v]) => v);

  return (
    <div className={`rounded-2xl p-4 ring-1 ${ok ? "bg-emerald-400/5 ring-emerald-400/30" : "bg-red-500/5 ring-red-500/20"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ${ok ? "bg-emerald-600" : "bg-red-500"}`}>
          {ok ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
        </span>
        <p className="text-[13.5px] font-semibold text-neutral-900 dark:text-neutral-50">{ok ? `${label} verified` : "Couldn't verify"}</p>
        <Chip tone={result.reused ? "emerald" : "amber"}>{result.reused ? "Earlier check reused · no charge" : "Paid check done"}</Chip>
      </div>
      {!ok && <p className="mt-2 text-[12.5px] text-red-700 dark:text-red-300">{result.message || "The provider couldn't confirm these details."}</p>}
      {rows.length > 0 && (
        <dl className="m-0 mt-3 grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
          {rows.map(([k, v, mono]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">{k}</dt>
              <dd className={`m-0 mt-0.5 truncate text-[13px] font-semibold text-neutral-800 dark:text-neutral-100 ${mono ? "font-mono" : ""}`}>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Enter details → verify (paid) → save, in one modal. */
function VerifyModal({ brandId, kind, path, record, onClose, onSaved }) {
  const k = KINDS[kind];
  const [v, setV] = useState(() =>
    kind === "BANK"
      ? { accountNumber: "", ifscCode: record?.ifscCode || "", accountType: record?.accountType || "" }
      : { value: (kind === "GST" ? record?.gstNumber : record?.pan) || "" }
  );
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(null); // "verify" | "save"
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const problems = fieldProblems(kind, v);
  const invalid = Object.values(problems).some(Boolean);
  const verified = Boolean(result?.isVerified);
  const gstInactive = kind === "GST" && verified && result.isActive === false;
  const failed = Boolean(result) && (!verified || gstInactive);
  const step = result ? (failed ? 1 : 2) : busy === "verify" ? 1 : 0;
  const onFile = onFileSummary(kind, record);

  // Only show a field's problem once something is typed, or after a Verify press.
  const fieldError = (key) => ((showErrors || v[key]) && problems[key]) || null;
  const errRing = (key) => (fieldError(key) ? "ring-1 ring-red-400/60" : "");
  const upper = (key) => (e) => setV((s) => ({ ...s, [key]: e.target.value.toUpperCase().replace(/\s/g, "") }));

  const runVerify = async () => {
    if (busy || result) return;
    if (invalid) {
      setShowErrors(true);
      return;
    }
    setBusy("verify");
    setError("");
    try {
      const res = await k.verify(brandId, v);
      if (res?.data) setResult(res.data);
      else setError("The provider didn't send a result. Try again in a moment.");
    } catch (err) {
      setError(v2ErrorText(err));
    } finally {
      setBusy(null);
    }
  };

  const runSave = async () => {
    setBusy("save");
    setError("");
    try {
      await k.save(brandId, result, v);
      onSaved(`${k.label} saved — the record is updated.`);
    } catch (err) {
      setError(v2ErrorText(err));
      setBusy(null);
    }
  };

  const editAgain = () => {
    setResult(null);
    setError("");
  };

  const hint = kind === "PAN" && path === "GST" ? `${k.hint} On the GST path it must be the PAN inside the GSTIN.` : k.hint;

  const footer = !result ? (
    <>
      <Btn onClick={onClose} disabled={Boolean(busy)}>
        Cancel
      </Btn>
      <Btn type="submit" tone="dark" busy={busy === "verify"}>
        <ShieldCheck size={13} /> Verify (paid)
      </Btn>
    </>
  ) : !failed ? (
    <>
      <Btn onClick={editAgain} disabled={Boolean(busy)}>
        <Pencil size={12} /> Change details
      </Btn>
      <Btn tone="primary" busy={busy === "save"} onClick={runSave}>
        <Check size={13} /> Save {k.noun}
      </Btn>
    </>
  ) : (
    <>
      <Btn onClick={onClose} disabled={Boolean(busy)}>
        Cancel
      </Btn>
      <Btn tone="dark" onClick={editAgain}>
        <Pencil size={12} /> Change details
      </Btn>
    </>
  );

  return (
    <V2Modal
      icon={k.icon}
      tint="sky"
      title={`${record ? "Change" : "Add"} ${k.noun}`}
      subtitle="Checked with the KYC provider first — only a verified result can be saved."
      busy={Boolean(busy)}
      onClose={onClose}
      onSubmit={runVerify}
      footer={footer}
    >
      <Steps active={step} failed={failed} />

      {onFile?.main && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-neutral-50 px-4 py-3 ring-1 ring-neutral-200/70 dark:bg-neutral-950/50 dark:ring-white/5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">On file now</p>
            <p className="mt-0.5 truncate font-mono text-[13px] font-semibold text-neutral-800 dark:text-neutral-100">{onFile.main}</p>
            {onFile.sub && <p className="truncate text-[12px] text-neutral-500">{onFile.sub}</p>}
          </div>
          <Chip tone={record?.isVerified ? "emerald" : "neutral"}>{record?.isVerified ? "Verified" : "Not verified"}</Chip>
        </div>
      )}

      {!result ? (
        <>
          {kind === "BANK" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Account number" required hint="9–18 digits, as printed on the passbook or cheque." error={fieldError("accountNumber")} className="sm:col-span-2">
                <input
                  value={v.accountNumber}
                  onChange={(e) => setV((s) => ({ ...s, accountNumber: e.target.value.replace(/\D/g, "") }))}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={18}
                  autoFocus
                  disabled={Boolean(busy)}
                  placeholder="e.g. 50100123456789"
                  className={`${inputClass} font-mono ${errRing("accountNumber")}`}
                />
              </FormField>
              <FormField label="IFSC" required hint="11 characters, e.g. HDFC0001234." error={fieldError("ifscCode")}>
                <input
                  value={v.ifscCode}
                  onChange={upper("ifscCode")}
                  autoComplete="off"
                  maxLength={11}
                  disabled={Boolean(busy)}
                  placeholder="HDFC0001234"
                  className={`${inputClass} font-mono ${errRing("ifscCode")}`}
                />
              </FormField>
              <FormField label="Account type" hint="Optional.">
                <select value={v.accountType} onChange={(e) => setV((s) => ({ ...s, accountType: e.target.value }))} disabled={Boolean(busy)} className={inputClass}>
                  <option value="">{record?.accountType ? "Keep current" : "Not specified"}</option>
                  {BANK_ACCOUNT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
          ) : (
            <FormField label={k.label} required hint={hint} error={fieldError("value")}>
              <input
                value={v.value}
                onChange={upper("value")}
                autoComplete="off"
                maxLength={k.maxLength}
                autoFocus
                disabled={Boolean(busy)}
                placeholder={k.placeholder}
                className={`${inputClass} font-mono tracking-wide ${errRing("value")}`}
              />
            </FormField>
          )}

          <div className="flex items-start gap-2.5 rounded-xl bg-amber-400/10 px-3.5 py-3 text-[12px] text-amber-800 dark:text-amber-300">
            <Info size={14} className="mt-0.5 shrink-0" />
            <p className="m-0">
              <span className="font-semibold">Paid check.</span>{" "}
              {kind === "BANK" ? "₹1 is sent to this account (penny drop) to confirm it." : "The number is checked with the KYC provider."} If this brand checked
              the same value recently, that answer is reused at no charge.
            </p>
          </div>
        </>
      ) : (
        <ResultPanel kind={kind} label={k.label} result={result} value={v} />
      )}

      {gstInactive && (
        <ModalAlert tone="warn">
          This GSTIN isn't active, so it can't be saved. If the business has no active GST, set the business status to "Registered, no GST" in Legal details.
        </ModalAlert>
      )}
      {error && <ModalAlert>{error}</ModalAlert>}
    </V2Modal>
  );
}

/* ---- Card -------------------------------------------------------------- */

function RecordBlock({ title, icon: Icon, verified, verifiedAt, children, action }) {
  return (
    <div className="rounded-2xl bg-white/60 p-3.5 ring-1 ring-neutral-200/60 dark:bg-neutral-950/40 dark:ring-white/5">
      {/* The action stays top-right; a long verified chip wraps under the title. */}
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <p className="flex min-h-7 min-w-0 flex-wrap items-center gap-1.5 text-[12.5px] font-semibold text-neutral-800 dark:text-neutral-100">
          <Icon size={14} className="text-neutral-400" />
          {title}
          {verified != null && (
            <Chip tone={verified ? "emerald" : "neutral"}>
              <span className="normal-case">{verified ? `Verified ${fmtDateTime(verifiedAt) || ""}` : "Not verified"}</span>
            </Chip>
          )}
        </p>
        {action}
      </div>
      {children}
    </div>
  );
}

export default function KycRecordsCard({ brandId, readOnly = false }) {
  const rawQuery = useBrandRaw(brandId);
  const statusQuery = useStatusRaw(brandId);
  const raw = rawQuery.data;
  const status = statusQuery.data;
  const [open, setOpen] = useState(null); // kind in the modal
  const [showAccount, setShowAccount] = useState(false);
  const [notice, setNotice] = useState("");

  if (!raw || !status) {
    return (
      <V2Card icon={ShieldCheck} tint="sky" title="PAN, GST & bank">
        <Loader variant="inline" label="Loading KYC records…" />
      </V2Card>
    );
  }

  const path = status.kycPath;
  const pan = raw.pan && typeof raw.pan === "object" ? raw.pan : null;
  const gst = raw.gst && typeof raw.gst === "object" ? raw.gst : null;
  const bank = raw.bank && typeof raw.bank === "object" ? raw.bank : null;
  const panKind = path === "UNREGISTERED" ? "OWNER_PAN" : "PAN";
  const records = { GST: gst, PAN: pan, OWNER_PAN: pan, BANK: bank };

  // Saved record → pencil icon (change); nothing saved yet → "+ Add".
  const editBtn = (kind) => {
    if (readOnly) return null;
    const openModal = () => {
      setNotice("");
      setOpen(kind);
    };
    return records[kind] ? (
      <IconBtn icon={Pencil} label={`Change ${KINDS[kind].noun}`} onClick={openModal} />
    ) : (
      <Btn onClick={openModal}>
        <Plus size={12} /> Add
      </Btn>
    );
  };

  return (
    <V2Card
      icon={ShieldCheck}
      tint="sky"
      title="PAN, GST & bank"
      subtitle={<span className="normal-case">Every change is checked with the KYC provider before it's saved.</span>}
    >
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        {path === "GST" || gst ? (
          <RecordBlock title="GSTIN" icon={Receipt} verified={gst ? Boolean(gst.isVerified) : null} verifiedAt={gst?.verifiedAt} action={path === "GST" && editBtn("GST")}>
            <div className="grid grid-cols-2 gap-2">
              <KV label="GSTIN" value={gst?.gstNumber} mono />
              <KV label="Legal name" value={gst?.legalName} />
              <KV label="Status" value={humanize(gst?.registrationStatus)} />
              <KV label="State code" value={gst?.stateCode} />
            </div>
            {path !== "GST" && gst && <p className="mt-2 text-[11.5px] normal-case text-neutral-500">Not on the GST path — this GSTIN isn't the brand's any more.</p>}
          </RecordBlock>
        ) : null}

        <RecordBlock title={panKind === "OWNER_PAN" ? "Owner PAN" : "PAN"} icon={CreditCard} verified={pan ? Boolean(pan.isVerified) : null} verifiedAt={pan?.verifiedAt} action={editBtn(panKind)}>
          <div className="grid grid-cols-2 gap-2">
            <KV label="PAN" value={pan?.pan} mono />
            <KV label="Name" value={pan?.fullName} />
            <KV label="Type" value={humanize(pan?.panType)} />
          </div>
          {panKind === "OWNER_PAN" && <p className="mt-2 text-[11.5px] normal-case text-neutral-500">Owner verification by ID document is in "Owner ID & KYC documents".</p>}
        </RecordBlock>

        <RecordBlock title="Bank account" icon={Landmark} verified={bank ? Boolean(bank.isVerified) : null} verifiedAt={bank?.verifiedAt} action={editBtn("BANK")}>
          <div className="grid grid-cols-2 gap-2">
            <KV label="Account number">
              {bank ? (
                <span className="inline-flex items-center gap-1.5 font-mono">
                  {showAccount ? bank.accountNumber || bank.maskedAccountNumber : bank.maskedAccountNumber || (bank.accountLast4Digits ? `•••• ${bank.accountLast4Digits}` : "••••")}
                  {bank.accountNumber && (
                    <button type="button" onClick={() => setShowAccount((s) => !s)} className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200" title={showAccount ? "Hide" : "Show the full number"}>
                      {showAccount ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  )}
                </span>
              ) : (
                <span className="font-normal text-neutral-400">Not set</span>
              )}
            </KV>
            <KV label="IFSC" value={bank?.ifscCode} mono />
            <KV label="Holder" value={bank?.accountHolderName} />
            <KV label="Type" value={humanize(bank?.accountType)} />
          </div>
        </RecordBlock>
      </div>

      {notice && (
        <Notice>
          <span className="normal-case">{notice}</span>
        </Notice>
      )}

      {open && (
        <VerifyModal
          brandId={brandId}
          kind={open}
          path={path}
          record={records[open]}
          onClose={() => setOpen(null)}
          onSaved={(text) => {
            setOpen(null);
            setNotice(text);
          }}
        />
      )}
    </V2Card>
  );
}
