import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Info,
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Store,
  Phone,
  Mail,
  Hash,
  AlertTriangle,
  Clock,
  RotateCcw,
  BadgeCheck,
  Loader2,
  CreditCard,
  Receipt,
  Tag,
  Calendar,
  ChevronRight,
  RefreshCw,
  LayoutDashboard,
  Landmark,
  History,
  Eye,
  Pencil,
} from "lucide-react";
import { BrandAvatar, StatusBadge, SectionCard, EmptyState, ToggleSwitch, StatChip, inputClass } from "../brand/BrandShared";
import { V2Modal, ModalAlert, FormField, Btn, Count } from "../brand/v2/shared";
import CommonEmptyState from "../../components/common/EmptyState";
import { REJECTION_REASONS } from "../brand/data/BrandData";
import { useBrandDetails } from "../brand/queries/brandQueries";
import { mapBrandDetail } from "../brand/brandMapper";
import { useVouchers } from "../voucher/queries/voucherQueries";
import ShowcaseAlbums from "../brand/ShowcaseAlbums";
import AccountDetailsTab from "../brand/BrandDetails/tabs/AccountDetailsTab";
import SubmittedDetails from "./SubmittedDetails";
import { REVIEW_TEXT_MAX } from "./reviewGate";
import SystemVerifyCard from "../brand/v2/SystemVerifyCard";
import VerificationTimeline from "../brand/v2/VerificationTimeline";
import { useStatusRaw } from "../brand/v2/hooks";
import { approvalState } from "../brand/v2/util";
import { AFTER_SUBMIT } from "../onboarding/onboardingFlow";
import { isNotFoundMessage, MISSING, orText } from "../../utils/helpers";
import Loader from "../../components/common/Loader";
import ValueOr from "../../components/common/ValueOr";

// GET /brands/get response → the flat brand-detail shape, plus the untouched
// payload as `raw` for the Business Details tab (stable reference so
// `select` only re-runs when the data changes).
const selectBrandDetail = (res) => {
  const raw = res?.data || res;
  return raw ? { ...mapBrandDetail(raw), raw } : null;
};

// Card chrome shared by the hero, sidebar panels and loading/error boxes.
const CARD =
  "rounded-3xl border border-white/80 bg-white/65 shadow-[0_8px_30px_rgba(16,185,129,0.07)] backdrop-blur-xl dark:border-white/5 dark:bg-neutral-900/60 dark:shadow-black/30";

// Hero glow per admin decision (approvalState key, from
// GET /brands/onboarding/status → verification). The system's verdict is
// advice only and has its own labels below — never "Approved".
const STATUS_ACCENTS = {
  APPROVED: "from-emerald-400/40 via-emerald-400/5",
  REJECTED: "from-red-400/40 via-red-400/5",
  REVOKED: "from-orange-400/40 via-orange-400/5",
  PENDING: "from-amber-400/40 via-amber-400/5",
};

const SYSTEM_VERDICT_LABELS = {
  APPROVED: "looks good",
  MANUAL_REVIEW: "needs a manual check",
  REJECTED: "found problems",
};

function formatDateTime(iso) {
  if (!iso) return MISSING.date;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return MISSING.date;
  return d.toLocaleString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// Local bento-tile variant of BrandShared's InfoRow. Not reusing InfoRow
// itself here since it's shared across other layouts that still want the
// plain divider-row look.
function DetailTile({ icon: Icon, label, value, fallback = MISSING.generic }) {
  return (
    <div className="rounded-xl bg-neutral-50 p-3 dark:bg-neutral-950/60">
      <p className="flex items-center gap-1.5 text-[10.5px] text-neutral-500">
        {Icon && <Icon size={11} className="shrink-0" />}
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-1 truncate text-[13px] font-semibold text-neutral-800 dark:text-neutral-200"><ValueOr value={value} fallback={fallback} /></p>
    </div>
  );
}

// Label ↔ value row used inside the sidebar panels.
function FactRow({ icon: Icon, label, children, tint = "bg-neutral-200/70 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400" }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-neutral-50 px-3.5 py-2.5 dark:bg-neutral-950/60">
      <span className="flex min-w-0 items-center gap-2.5 text-[12.5px] text-neutral-600 dark:text-neutral-400">
        {Icon && (
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tint}`}>
            <Icon size={13} />
          </span>
        )}
        <span className="truncate">{label}</span>
      </span>
      <span className="min-w-0 truncate text-right text-[12.5px] font-medium text-neutral-800 dark:text-neutral-200">{children}</span>
    </div>
  );
}

// Small pill in the hero's meta row.
function MetaPill({ icon: Icon, children, className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-neutral-200/80 bg-white/70 px-2.5 py-1 text-[11.5px] font-medium text-neutral-600 dark:border-neutral-800 dark:bg-neutral-950/50 dark:text-neutral-400 ${className}`}
    >
      {Icon && <Icon size={12} className="shrink-0" />}
      {children}
    </span>
  );
}

// Loading / error wrapper for anything fed by GET /brands/get.
function BrandDetailState({ loading, error, onRetry, what, children }) {
  if (loading) {
    return (
      <div className={`${CARD} p-5`}>
        <Loader variant="inline" center className="py-6" label={`Loading ${what}…`} />
      </div>
    );
  }
  if (error) {
    return (
      <div className={`${CARD} p-5`}>
        <CommonEmptyState
          variant="compact"
          tone="error"
          icon="error"
          title={`Couldn't load ${what}`}
          description={error}
          action={{ label: "Try again", icon: RefreshCw, onClick: onRetry }}
        />
      </div>
    );
  }
  return children;
}

// Pill tab bar; `count` shows a small badge (red when `alert`).
function TabBar({ tabs, active, onChange }) {
  return (
    <div className={`${CARD} no-scrollbar flex gap-1 overflow-x-auto p-1.5`} role="tablist">
      {tabs.map((t) => {
        const isActive = active === t.key;
        const Icon = t.icon;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(t.key)}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl px-3.5 py-2 text-[12.5px] font-medium transition-all ${
              isActive
                ? "bg-emerald-400 text-neutral-950 shadow-sm"
                : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
            }`}
          >
            <Icon size={14} />
            {t.label}
            {t.count > 0 && (
              <span
                className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${
                  isActive
                    ? "bg-neutral-950/15 text-neutral-950"
                    : t.alert
                    ? "bg-red-500/10 text-red-600 dark:text-red-400"
                    : "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                }`}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ---- Decision modals ---------------------------------------------------
   Same frame as the brand page's edit modals (V2Modal). Each `onConfirm`
   resolves true on success, and the modal closes. On a failure (e.g. a 409 —
   the page re-reads the latest state) what was typed stays, and the error
   shows inside the modal too: the page banner sits behind the overlay. */

// Where the offline deed is recorded once the vendor has submitted (the
// wizard is locked then): the brand page's Partnership deed card.
const deedLink = (brandId) => `/brands/${brandId}?tab=${encodeURIComponent("Onboarding & KYC")}`;

function ApproveModal({ brandId, brandName, gate, busy, actionError, onConfirm, onClose }) {
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const blocked = gate?.approveBlocked || null;
  const confirm = gate?.approveConfirm || null;

  const submit = async () => {
    if (busy || blocked) return;
    setTried(true);
    if (await onConfirm(note.trim())) onClose();
  };

  return (
    <V2Modal
      icon={CheckCircle2}
      tint="emerald"
      title="Approve brand"
      subtitle={`${brandName} goes live for customers.`}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Btn onClick={onClose} disabled={busy}>
            Cancel
          </Btn>
          <Btn type="submit" tone="primary" busy={busy} disabled={Boolean(blocked)}>
            <CheckCircle2 size={13} /> {confirm ? "Approve anyway" : "Approve"}
          </Btn>
        </>
      }
    >
      {confirm && !blocked && <ModalAlert tone="warn">{confirm}</ModalAlert>}
      {blocked && (
        <ModalAlert tone="warn">
          {blocked}
          {gate?.deedMissing && (
            <>
              {" "}
              <Link to={deedLink(brandId)} className="font-semibold underline">
                Record the deed
              </Link>
            </>
          )}
        </ModalAlert>
      )}
      <FormField label="Note" hint="Optional — recorded in the history." aside={<Count value={note} max={REVIEW_TEXT_MAX} />}>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          maxLength={REVIEW_TEXT_MAX}
          autoFocus
          disabled={busy}
          placeholder="e.g. Bank passbook manually verified over call"
          className={`${inputClass} resize-none`}
        />
      </FormField>
      {tried && actionError && <ModalAlert>{actionError}</ModalAlert>}
    </V2Modal>
  );
}

function RejectModal({ brandName, rejectBlocked, busy, actionError, onConfirm, onClose }) {
  const [choice, setChoice] = useState(REJECTION_REASONS[0]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [tried, setTried] = useState(false);
  const other = choice === "Other";
  const reason = other ? note.trim() : note.trim() ? `${choice} — ${note.trim()}` : choice;
  const tooLong = reason.length > REVIEW_TEXT_MAX;

  const submit = async () => {
    if (busy || rejectBlocked) return;
    if (other && !note.trim()) return setError("Describe the reason so the vendor knows what to fix.");
    if (tooLong) return setError(`The reason can be at most ${REVIEW_TEXT_MAX} characters.`);
    setError("");
    setTried(true);
    if (await onConfirm(reason)) onClose();
  };

  return (
    <V2Modal
      icon={XCircle}
      tint="red"
      title="Reject brand"
      subtitle={`The vendor sees this reason, fixes ${brandName} and submits again.`}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Btn onClick={onClose} disabled={busy}>
            Cancel
          </Btn>
          <Btn type="submit" tone="danger" busy={busy} disabled={tooLong || Boolean(rejectBlocked)}>
            <XCircle size={13} /> Reject
          </Btn>
        </>
      }
    >
      {rejectBlocked && <ModalAlert tone="warn">{rejectBlocked}</ModalAlert>}
      <FormField label="Reason" required>
        <select value={choice} onChange={(e) => setChoice(e.target.value)} disabled={busy} className={inputClass}>
          {REJECTION_REASONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </FormField>
      <FormField
        label={other ? "Describe the reason" : "Additional note"}
        required={other}
        hint={other ? "Tell the vendor exactly what to fix." : "Optional — details that help the vendor fix it."}
        error={error || null}
        aside={<span className={`text-[10.5px] tabular-nums ${tooLong ? "text-red-500" : "text-neutral-400"}`}>{reason.length}/{REVIEW_TEXT_MAX}</span>}
      >
        <textarea
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (error) setError("");
          }}
          rows={3}
          disabled={busy}
          placeholder="e.g. The FSSAI licence photo is blurred — upload a clear copy."
          className={`${inputClass} resize-none ${error ? "ring-1 ring-red-400/60" : ""}`}
        />
      </FormField>
      {tried && actionError && <ModalAlert>{actionError}</ModalAlert>}
    </V2Modal>
  );
}

function RevokeModal({ brandName, busy, actionError, onConfirm, onClose }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [tried, setTried] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!reason.trim()) return setError("A reason is required — the vendor sees it.");
    setError("");
    setTried(true);
    if (await onConfirm(reason.trim())) onClose();
  };

  return (
    <V2Modal
      icon={RotateCcw}
      tint="amber"
      title="Revoke approval"
      subtitle={`${brandName} stops being live for customers.`}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Btn onClick={onClose} disabled={busy}>
            Cancel
          </Btn>
          <Btn type="submit" tone="danger" busy={busy}>
            <RotateCcw size={13} /> Revoke approval
          </Btn>
        </>
      }
    >
      <ul className="m-0 list-none space-y-1.5 rounded-xl bg-neutral-50 px-3.5 py-3 text-[12.5px] text-neutral-600 ring-1 ring-neutral-200/70 dark:bg-neutral-950/50 dark:text-neutral-400 dark:ring-white/5">
        <li>• Customers stop seeing the brand and its vouchers — no new claims.</li>
        <li>• The vendor stays on the dashboard with a banner, can fix every detail and resubmit.</li>
        <li>• Outlet staff keep working; paid claims and settlements carry on.</li>
        <li>• The verified badge is removed.</li>
      </ul>
      <FormField label="Reason" required hint="Shown to the vendor." error={error || null} aside={<Count value={reason} max={REVIEW_TEXT_MAX} />}>
        <textarea
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError("");
          }}
          rows={3}
          maxLength={REVIEW_TEXT_MAX}
          autoFocus
          disabled={busy}
          placeholder="e.g. GST was cancelled after approval — upload fresh documents and resubmit."
          className={`${inputClass} resize-none ${error ? "ring-1 ring-red-400/60" : ""}`}
        />
      </FormField>
      {tried && actionError && <ModalAlert>{actionError}</ModalAlert>}
    </V2Modal>
  );
}

export default function VerificationDetails({
  verification,
  onBack,
  // Each resolves true on success; forms keep what was typed until then.
  onApprove,
  onReject,
  onSetReviewed,
  onRevoke,
  // reviewGate.useReviewGate: { approveBlocked, rejectBlocked, approveConfirm, deedMissing }.
  gate = null,
  busyAction,
  actionError,
  // View only (New Onboarding) — no Approve / Reject / Revoke / Reviewed
  // controls; decisions happen on Brand Waiting.
  readOnly = false,
}) {
  const { brand } = verification;
  const brandId = verification.brandId || brand?.id;

  // The admin's decision comes from the server (GET /brands/onboarding/status
  // → verification), never from the system score or our own rules.
  const statusQuery = useStatusRaw(brandId);
  const serverVerification = statusQuery.data?.verification ?? null;
  const approval = approvalState(serverVerification);
  const statusLabel = statusQuery.isPending ? "Loading…" : approval.label;
  const accent = STATUS_ACCENTS[approval.key] || "from-neutral-500/20 via-neutral-500/0";
  const awaitingDecision = !statusQuery.isPending && (approval.key === "PENDING" || approval.key === "NOT_SUBMITTED");

  // Edit — this page only reviews. Before submit: the onboarding wizard (any
  // step up to the vendor's current one). After submit the wizard is locked,
  // so: the brand page's "Onboarding & KYC" tab (legal, PAN / GST / bank,
  // documents, billing, deed) — also the fallback if the status didn't load.
  const ownerScreen = statusQuery.data?.currentScreen;
  const inOnboarding = Boolean(ownerScreen) && !AFTER_SUBMIT.includes(ownerScreen);
  const editLink = statusQuery.isPending
    ? null
    : inOnboarding
      ? { to: `/brand/onboard/${brandId}`, label: "Continue onboarding", hint: "Open the onboarding wizard — every step up to the vendor's current one can be edited" }
      : { to: `/brands/${brandId}?tab=${encodeURIComponent("Onboarding & KYC")}`, label: "Edit details", hint: "Brand page → Onboarding & KYC: legal details, PAN / GST / bank, documents, billing address, deed" };

  const [tab, setTab] = useState("overview");
  const [decision, setDecision] = useState(null); // open modal: "approve" | "reject" | "revoke"

  // The admin's decision is driven by the brand itself, not the system's
  // verdict (that's only advice — onboarding v2 guide §4). Approve / Reject
  // on any brand that isn't approved, after submit; Approve also needs the
  // deed (gate). A rejected / revoked attempt can still be approved — the
  // form then asks "approve anyway?" (gate.approveConfirm) — but a rejected
  // one can't be rejected again (409). An approved brand can be revoked.
  const brandApproved = Boolean(verification.brand?.isApproved);
  const attemptClosed = verification.isRejected || verification.isRevoked;
  const canReview = !readOnly && !brandApproved;
  const canRevoke = !readOnly && brandApproved;
  const approveBlocked = gate?.approveBlocked || null;
  const rejectBlocked = gate?.rejectBlocked || null;
  // The system's advice: the re-score after a post-submit add (latestStatus)
  // wins over the submit-time verdict.
  const systemVerdictText = SYSTEM_VERDICT_LABELS[verification.latestStatus || verification.status];
  // The re-score after a post-submit add (latestScore) wins over the submit one.
  const adviceScore = verification.latestScore ?? verification.score;
  // No verification record yet (vendor hasn't submitted) — attemptNumber is 0.
  const attemptCaption = verification.attemptNumber ? `Attempt #${verification.attemptNumber}` : "Not submitted yet";

  // Per-action busy flags — only the button actually clicked spins, but
  // every action button is disabled while any one request is in flight so
  // the same record can't take two conflicting actions at once.
  const anyBusy = Boolean(busyAction);
  const approveBusy = busyAction === "approve";
  const rejectBusy = busyAction === "reject";
  const reviewedBusy = busyAction === "reviewed";
  const revokeBusy = busyAction === "revoke";

  // Account details + Plan / Subscription — GET /brands/get?brandId=...
  // (same fully-populated payload the Brand folder's detail page uses).
  const brandDetailQuery = useBrandDetails(brandId, { select: selectBrandDetail });
  const brandDetail = brandDetailQuery.data ?? null;
  const brandDetailLoading = brandDetailQuery.isPending;
  const brandDetailError = brandDetailQuery.error?.message ?? "";
  const retryBrandDetail = () => brandDetailQuery.refetch();

  // Listing data — the vouchers this brand has created, GET
  // /vouchers/versions/get-all?brandId=...
  const vouchersQuery = useVouchers(
    { brandId, page: 1, limit: 20 },
    {
      enabled: Boolean(brandId),
      // "Not found" just means no vouchers yet (below) — retrying won't help.
      retry: (count, err) => !isNotFoundMessage(err.message) && count < 1,
    }
  );
  const vouchers = vouchersQuery.data?.data?.data ?? [];
  const vouchersLoading = vouchersQuery.isPending;
  // The backend throws a "not found"-style message (e.g. "No any
  // voucherversion found") when a brand simply has zero vouchers yet
  // — that's a normal empty state, not a real failure, so don't show
  // it as an error.
  const vouchersError =
    vouchersQuery.error && !isNotFoundMessage(vouchersQuery.error.message) ? vouchersQuery.error.message : "";

  // Brand-card values — the verification record first, then GET /brands/get
  // (most onboarding brands have no verification record yet).
  const brandEmail = brand.email || brandDetail?.contactEmail;
  const brandWhatsapp = brand.whatsappNumber || brandDetail?.contactPhone;
  const legalName = brand.legalBusinessName || brandDetail?.legalBusinessName;

  const tabs = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "business", label: "Business Details", icon: Store },
    { key: "account", label: "Account Details", icon: Landmark },
    { key: "listings", label: "Listings & Showcase", icon: Tag, count: vouchers.length },
    { key: "timeline", label: "Timeline", icon: History },
  ];

  /* ---------------------------------------------------------------- tabs */

  const brandCard = (
    <SectionCard title="Brand">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <DetailTile icon={Hash} label="Merchant ID" value={brand.merchantId} fallback={MISSING.id} />
        <DetailTile icon={Phone} label="Mobile" value={brand.mobile} fallback={MISSING.phone} />
        <DetailTile icon={Phone} label="WhatsApp" value={brandWhatsapp} fallback={MISSING.phone} />
        <DetailTile icon={Mail} label="Email" value={brandEmail} fallback={MISSING.email} />
        <DetailTile icon={Store} label="Entity Type" value={brand.businessEntityType} fallback="Not added" />
        <DetailTile icon={Store} label="Registration" value={brand.businessRegistrationStatus} fallback="Not added" />
        <DetailTile icon={RotateCcw} label="Verification Attempts" value={brand.verificationAttemptCount ?? 0} />
        <DetailTile icon={Calendar} label="Submitted" value={verification.createdAt ? formatDateTime(verification.createdAt) : null} fallback={MISSING.date} />
        <DetailTile icon={Clock} label="Last Updated" value={verification.updatedAt ? formatDateTime(verification.updatedAt) : null} fallback={MISSING.date} />
      </div>
    </SectionCard>
  );

  const overviewTab = (
    <div className="space-y-4">
      {brandCard}

      {/* GET /brands/get → systemVerify (status.systemChecks before submit) */}
      {brandId && <SystemVerifyCard brandId={brandId} />}
    </div>
  );

  // PAN / GST / Bank + contact — same view as Live Brand's Account Details
  // tab. A step the vendor hasn't done yet has no record ("Not added").
  const accountTab = (
    <BrandDetailState loading={brandDetailLoading} error={brandDetailError} onRetry={retryBrandDetail} what="account details">
      {brandDetail ? (
        <AccountDetailsTab brand={brandDetail} defaultOpen />
      ) : (
        <EmptyState label="No account details available." />
      )}
    </BrandDetailState>
  );

  // Everything the vendor filled in during onboarding — business profile,
  // owner contact, outlet + location, working hours, step-by-step progress.
  const businessTab = (
    <BrandDetailState loading={brandDetailLoading} error={brandDetailError} onRetry={retryBrandDetail} what="business details">
      <SubmittedDetails raw={brandDetail?.raw} />
    </BrandDetailState>
  );

  const listingsTab = (
    <div className="space-y-4">
      {/* Vouchers this brand has created, GET /vouchers/versions/get-all?brandId=... */}
      <SectionCard title="Listing Data" icon={Tag}>
        {vouchersLoading ? (
          <Loader variant="inline" center className="py-6" label="Loading listings…" />
        ) : vouchersError ? (
          <CommonEmptyState
            variant="compact"
            tone="error"
            icon="error"
            title="Couldn't load listings"
            description={vouchersError}
            action={{ label: "Try again", icon: RefreshCw, onClick: () => vouchersQuery.refetch() }}
          />
        ) : vouchers.length ? (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {vouchers.map((v) => (
              <div
                key={v._id}
                className="flex items-center justify-between gap-3 rounded-xl bg-neutral-50 px-3.5 py-2.5 transition-colors hover:bg-neutral-100 dark:bg-neutral-950/60 dark:hover:bg-neutral-900"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-600 dark:text-emerald-400">
                    <Tag size={13} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-medium text-neutral-800 dark:text-neutral-200">{v.name}</p>
                    <p className="mt-0.5 text-[11px] text-neutral-500">{v.versionCode || "No version"}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-neutral-200 px-2 py-0.5 text-[10.5px] font-semibold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                  {v.status ? v.status.replace(/_/g, " ") : "No status"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState label="No vouchers created by this brand yet." />
        )}
      </SectionCard>

      {/* Showcase — same albums view as Live Brand's details page.
          ShowcaseAlbums has its own heading, hence a plain card. */}
      {brandId && (
        <div className={`${CARD} p-5`}>
          <ShowcaseAlbums brand={{ id: brandId }} readOnly={readOnly} />
        </div>
      )}
    </div>
  );

  // GET /brands/verifications/history?brandId= — every §4 action; the
  // admin can narrow it to this attempt (server filter).
  const timelineTab = <VerificationTimeline brandId={brandId} systemVerifyId={verification.id || null} />;

  const tabContent = {
    overview: overviewTab,
    business: businessTab,
    account: accountTab,
    listings: listingsTab,
    timeline: timelineTab,
  }[tab];

  /* ------------------------------------------------------------- sidebar */

  const decisionPanel = (
    <div className={`${CARD} p-5`}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[14px] font-bold text-neutral-900 dark:text-neutral-50">
          <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400" />
          {readOnly ? "Verification Status" : "Decision"}
        </p>
        <StatusBadge status={statusLabel} activeLabel="Approved" />
      </div>

      {brandApproved && (
        <div className="mb-3.5 flex items-start gap-2.5 rounded-xl bg-emerald-400/10 p-3.5">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p className="text-[12.5px] text-emerald-700 dark:text-emerald-300">This brand has been approved by admin.</p>
        </div>
      )}
      {/* Awaiting the admin. The system's verdict is shown as advice only. */}
      {!brandApproved && awaitingDecision && (
        <div className="mb-3.5 flex items-start gap-2.5 rounded-xl bg-sky-400/10 p-3.5">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400" />
          <p className="text-[12.5px] text-sky-700 dark:text-sky-300">
            {readOnly
              ? "The vendor is still onboarding — once they submit, approve or reject this brand from Brand Waiting."
              : "This brand is awaiting your decision."}
          </p>
        </div>
      )}
      {verification.attemptNumber > 0 && systemVerdictText && !attemptClosed && !brandApproved && (
        <div className="mb-3.5 flex items-start gap-2.5 rounded-xl bg-neutral-500/5 p-3.5">
          <Info size={16} className="mt-0.5 shrink-0 text-neutral-500" />
          <p className="text-[12.5px] text-neutral-600 dark:text-neutral-400">
            <span className="font-medium">Advice only:</span> the system check {systemVerdictText}
            {adviceScore != null ? ` (score ${adviceScore}/100)` : ""}. The decision is yours.
          </p>
        </div>
      )}
      {approval.key === "REJECTED" && (
        <div className="mb-3.5 flex items-start gap-2.5 rounded-xl bg-red-500/10 p-3.5">
          <XCircle size={16} className="mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <p className="text-[12.5px] font-medium text-red-700 dark:text-red-300">Rejected</p>
            <p className="mt-0.5 text-[12.5px] text-red-700/80 dark:text-red-300/80">
              {serverVerification?.rejectionReason || verification.rejectionReason || "No reason recorded."}
            </p>
          </div>
        </div>
      )}
      {approval.key === "REVOKED" && (
        <div className="mb-3.5 flex items-start gap-2.5 rounded-xl bg-orange-400/10 p-3.5">
          <RotateCcw size={16} className="mt-0.5 shrink-0 text-orange-600 dark:text-orange-400" />
          <div>
            <p className="text-[12.5px] font-medium text-orange-700 dark:text-orange-300">Revoked</p>
            <p className="mt-0.5 text-[12.5px] text-orange-700/80 dark:text-orange-300/80">
              {serverVerification?.revokeReason || verification.revokeReason || "No reason recorded."}
            </p>
          </div>
        </div>
      )}
      {attemptClosed && !readOnly && !brandApproved && (
        <p className="mb-3.5 text-[12px] text-neutral-500">
          Waiting for the vendor to fix the details and resubmit. You can still approve now — you'll be asked to confirm.
        </p>
      )}

      {/* Approve / Reject — after submit, each in a modal; Approve also needs
          the deed and, on a rejected / revoked attempt, an "approve anyway"
          confirmation. */}
      {canReview && (
        <>
          <div className="flex gap-2.5">
            <button
              onClick={() => setDecision("approve")}
              disabled={anyBusy || Boolean(approveBlocked)}
              title={approveBlocked || "Approve"}
              className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-400 text-[13px] font-semibold text-neutral-950 transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {approveBusy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
              Approve
            </button>
            <button
              onClick={() => setDecision("reject")}
              disabled={anyBusy || Boolean(rejectBlocked)}
              title={rejectBlocked || "Reject"}
              className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-red-500/40 text-[13px] font-semibold text-red-600 transition-colors hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-60 dark:text-red-400"
            >
              {rejectBusy ? <Loader2 size={15} className="animate-spin" /> : <XCircle size={15} />}
              Reject
            </button>
          </div>
          {approveBlocked && (
            <p className="mt-2.5 text-[12px] text-amber-700 dark:text-amber-300">
              {approveBlocked}
              {gate?.deedMissing && (
                <>
                  {" "}
                  <Link to={deedLink(brandId)} className="font-semibold underline">
                    Record the deed
                  </Link>
                </>
              )}
            </p>
          )}
        </>
      )}

      {/* Revoke Approval — available on an approved verification, in a
          modal: { action: "REVOKED", revokeReason }. */}
      {canRevoke && (
        <button
          onClick={() => setDecision("revoke")}
          disabled={anyBusy}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-orange-400/40 text-[13px] font-semibold text-orange-600 transition-colors hover:bg-orange-400/10 disabled:cursor-not-allowed disabled:opacity-60 dark:text-orange-400"
        >
          {revokeBusy ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
          Revoke Approval
        </button>
      )}

      {/* Reviewed ("seen") flag — always sent as an explicit boolean
          ({ action: "REVIEWED", isReviewed }, #24 note 3); it can't change on
          an approved brand, and needs a submitted attempt. */}
      {!readOnly && !brandApproved && verification.attemptNumber > 0 && (
        <div className="mt-4 flex items-center gap-2 border-t border-neutral-200/70 pt-4 dark:border-neutral-800">
          <BadgeCheck size={14} className={verification.isReviewed ? "text-sky-600 dark:text-sky-400" : "text-neutral-500"} />
          <span className="text-[12.5px] font-medium text-neutral-700 dark:text-neutral-300">Reviewed</span>
          {reviewedBusy && <Loader2 size={11} className="animate-spin text-neutral-500" />}
          <ToggleSwitch checked={Boolean(verification.isReviewed)} onChange={anyBusy ? undefined : () => onSetReviewed(!verification.isReviewed)} />
        </div>
      )}
    </div>
  );

  // Plan + subscription in one panel — GET /brands/get?brandId=...
  const planPanel = (
    <BrandDetailState loading={brandDetailLoading} error={brandDetailError} onRetry={retryBrandDetail} what="plan">
      <SectionCard title="Plan & Subscription" icon={CreditCard}>
        {brandDetail ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <StatChip icon={BadgeCheck} label="Plan" value={brandDetail.subscriptionPlan} tint="emerald" />
              <StatChip icon={CreditCard} label="Price" value={brandDetail.planPrice} tint="violet" />
              <StatChip icon={Tag} label="Type" value={brandDetail.planType} tint="sky" />
              <StatChip icon={Clock} label="Term" value={brandDetail.subscriptionTerm} tint="amber" />
            </div>

            {brandDetail.subscriptionDetail ? (
              <>
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 p-4 text-white">
                  <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-white/10" />
                  <div className="relative flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10.5px] font-medium text-emerald-100">Paid Amount</p>
                      <p className="mt-0.5 text-[17px] font-bold leading-tight">
                        ₹{Number(brandDetail.subscriptionDetail.paidAmount).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10.5px] font-medium text-emerald-100">Due Amount</p>
                      <p className="mt-0.5 text-[17px] font-bold leading-tight">
                        ₹{Number(brandDetail.subscriptionDetail.dueAmount).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>
                  <div className="relative mt-3 flex flex-wrap gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        brandDetail.subscriptionDetail.isActive ? "bg-white/20 text-white" : "bg-white/10 text-emerald-100"
                      }`}
                    >
                      {brandDetail.subscriptionDetail.isActive ? "Active" : "Inactive"}
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-emerald-100">
                      {orText(brandDetail.subscriptionDetail.status, "No status")}
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-emerald-100">
                      {brandDetail.expiredInDays}d left
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <FactRow icon={Receipt} label="Subscription ID" tint="bg-violet-400/10 text-violet-600 dark:text-violet-400">
                    <span className="font-mono text-[11.5px] tracking-tight">
                      <ValueOr value={brandDetail.subscriptionDetail.subscriptionId} fallback={MISSING.id} />
                    </span>
                  </FactRow>
                  <FactRow icon={Receipt} label="Transaction ID" tint="bg-violet-400/10 text-violet-600 dark:text-violet-400">
                    <span className="font-mono text-[11.5px] tracking-tight">
                      <ValueOr value={brandDetail.subscriptionDetail.transactionId} fallback={MISSING.id} />
                    </span>
                  </FactRow>
                  <FactRow icon={Calendar} label="Start Date" tint="bg-sky-400/10 text-sky-600 dark:text-sky-400">
                    <ValueOr value={brandDetail.subscriptionDetail.startDateDisplay} fallback={MISSING.date} />
                  </FactRow>
                  <FactRow icon={Calendar} label="End Date" tint="bg-sky-400/10 text-sky-600 dark:text-sky-400">
                    <ValueOr value={brandDetail.subscriptionDetail.endDateDisplay} fallback="No end date" />
                  </FactRow>
                </div>
              </>
            ) : (
              <EmptyState label="No subscription record for this brand yet." />
            )}
          </div>
        ) : (
          <EmptyState label="No plan data available." />
        )}
      </SectionCard>
    </BrandDetailState>
  );

  const factsPanel = (
    <SectionCard title="Quick Facts">
      <div className="divide-y divide-neutral-200/70 text-[12.5px] dark:divide-neutral-800">
        {[
          ["Submissions", verification.submissionCount ?? 0],
          ["Rejections", verification.rejectionCount ?? 0],
          ["Revocations", verification.revocationCount ?? 0],
          ["Submitted", formatDateTime(verification.createdAt)],
          ["Last Updated", formatDateTime(verification.updatedAt)],
        ].map(([label, value]) => (
          <div key={label} className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
            <span className="text-neutral-500">{label}</span>
            <span className="font-medium text-neutral-800 dark:text-neutral-200">{value}</span>
          </div>
        ))}
      </div>
    </SectionCard>
  );

  /* ---------------------------------------------------------------- page */

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Top bar — back + breadcrumb */}
      <div className="mb-4 flex items-center gap-3">
        <button
          onClick={onBack}
          aria-label="Back to onboarding"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-neutral-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] transition-colors hover:text-neutral-900 dark:bg-neutral-900 dark:text-neutral-400 dark:shadow-black/20 dark:hover:text-neutral-100"
        >
          <ArrowLeft size={16} />
        </button>
        <nav className="flex min-w-0 items-center gap-1 text-[12.5px] text-neutral-500" aria-label="Breadcrumb">
          <button onClick={onBack} className="shrink-0 hover:text-neutral-800 dark:hover:text-neutral-200">
            {readOnly ? "New Onboarding" : "Brand Waiting"}
          </button>
          <ChevronRight size={13} className="shrink-0" />
          <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">{brand.brandName}</span>
        </nav>
      </div>

      {/* Hero */}
      <div className={`relative mb-4 overflow-hidden ${CARD}`}>
        <div className={`pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b ${accent} opacity-90`} />

        <div className="relative flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="shrink-0 rounded-2xl shadow-sm ring-4 ring-white/80 dark:ring-neutral-950">
              <BrandAvatar brand={brand} size="xl" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-semibold tracking-tight text-neutral-900 sm:text-xl dark:text-neutral-50">
                  {brand.brandName}
                </h1>
                <StatusBadge status={statusLabel} activeLabel="Approved" />
                {readOnly && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-neutral-900/5 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-neutral-500 dark:bg-white/10 dark:text-neutral-400">
                    <Eye size={11} /> View only
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-[12.5px] text-neutral-500">
                {[brand.uniqueId, legalName].filter(Boolean).join(" · ") || MISSING.id}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <MetaPill icon={RotateCcw}>{attemptCaption}</MetaPill>
                {verification.createdAt && <MetaPill icon={Calendar}>Submitted {formatDateTime(verification.createdAt)}</MetaPill>}
                {brand.businessEntityType && <MetaPill icon={Store}>{brand.businessEntityType.replace(/_/g, " ")}</MetaPill>}
                {brand.merchantId && (
                  <MetaPill icon={Hash} className="font-mono">
                    {brand.merchantId}
                  </MetaPill>
                )}
                {verification.isReviewed && (
                  <MetaPill icon={BadgeCheck} className="border-sky-200 text-sky-600 dark:border-sky-500/30 dark:text-sky-400">
                    Reviewed
                  </MetaPill>
                )}
              </div>
            </div>
          </div>

          {(verification.attemptNumber > 0 || editLink) && (
            <div className="flex shrink-0 flex-wrap items-center gap-3 lg:flex-col lg:items-end">
              {/* The system's score, as sent — advice only, no colours / thresholds. */}
              {verification.attemptNumber > 0 && (
                <div className="rounded-2xl bg-white/70 px-4 py-3 ring-1 ring-neutral-200/60 dark:bg-neutral-950/50 dark:ring-white/5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">System check · advice only</p>
                  <p className="mt-1 text-[18px] font-bold leading-none tabular-nums text-neutral-900 dark:text-neutral-50">
                    {adviceScore ?? "—"}
                    <span className="ml-0.5 text-[11px] font-medium text-neutral-500">/100</span>
                  </p>
                  {systemVerdictText && <p className="mt-1 text-[11.5px] text-neutral-500">The system {systemVerdictText}.</p>}
                </div>
              )}
              {editLink && (
                <Link
                  to={editLink.to}
                  title={editLink.hint}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 text-[12.5px] font-semibold text-neutral-800 transition-colors hover:border-emerald-400/60 hover:text-emerald-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:text-emerald-400"
                >
                  <Pencil size={13} />
                  {editLink.label}
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      {actionError && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-[12.5px] text-red-600 dark:text-red-400">
          <AlertTriangle size={14} className="shrink-0" />
          {actionError}
        </div>
      )}

      {/* Body — tabbed main column + sticky sidebar */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <TabBar tabs={tabs} active={tab} onChange={setTab} />
          <div role="tabpanel">{tabContent}</div>
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:self-start">
          {decisionPanel}
          {planPanel}
          {factsPanel}
        </aside>
      </div>

      {decision === "approve" && canReview && (
        <ApproveModal
          brandId={brandId}
          brandName={brand.brandName}
          gate={gate}
          busy={anyBusy}
          actionError={actionError}
          onConfirm={onApprove}
          onClose={() => setDecision(null)}
        />
      )}
      {decision === "reject" && canReview && (
        <RejectModal
          brandName={brand.brandName}
          rejectBlocked={rejectBlocked}
          busy={anyBusy}
          actionError={actionError}
          onConfirm={onReject}
          onClose={() => setDecision(null)}
        />
      )}
      {decision === "revoke" && canRevoke && (
        <RevokeModal brandName={brand.brandName} busy={anyBusy} actionError={actionError} onConfirm={onRevoke} onClose={() => setDecision(null)} />
      )}
    </div>
  );
}
