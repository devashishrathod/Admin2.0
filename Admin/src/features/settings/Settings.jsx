import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Save,
  X,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Store,
  Users,
  ShieldCheck,
  Lock,
  Smartphone,
  ChevronDown,
  Scale,
  HardDrive,
  Palette,
  RefreshCw,
} from "lucide-react";
import { updateSettings } from "./services/SettingsApi";
import { settingsQueryOptions, useSettings } from "./queries/settingsQueries";
import LegalDocsPanel from "../legal/LegalDocsPanel";
import AppearanceThemePicker from "./components/AppearanceThemePicker";
import Loader from "../../components/common/Loader";
import EmptyState from "../../components/common/EmptyState";
import ConfirmActionModal from "../../components/common/ConfirmActionModal";

/* -------------------------------------------------------------------------
 * Sidebar tree — confirmed against the real GET /settings/get response.
 * Each top-level group (Vendor/Customer/Security/Admin/App) nests its own
 * real sub-sections. Appearance is the first leaf and opens by default.
 * ---------------------------------------------------------------------- */
const SECTIONS = [
  // Per-device look (ThemeContext + localStorage), not a field on the
  // settings document — no Save button; see isLocalOnlySection below.
  { id: "appearance", label: "Appearance", icon: Palette },
  {
    id: "vendor",
    label: "Vendor Setting",
    icon: Store,
    children: [
      { id: "vendor.voucher", label: "Voucher" },
      { id: "vendor.showcase", label: "Showcase" },
      { id: "vendor.onboarding", label: "Onboarding & KYC" },
      { id: "vendor.subscription", label: "Subscription" },
      { id: "vendor.notification", label: "Notification" },
    ],
  },
  {
    id: "customer",
    label: "Customer Setting",
    icon: Users,
    children: [
      { id: "customer.convenienceFee", label: "Convenience Fee" },
      { id: "customer.tax", label: "Tax" },
      { id: "customer.promoCode", label: "Promo Code" },
      { id: "customer.claim", label: "Claim" },
      { id: "customer.brandVisibility", label: "Brand Visibility" },
      { id: "customer.notification", label: "Notifications" },
      { id: "customer.invoice", label: "Invoice" },
      { id: "customer.settlement", label: "Settlement" },
      { id: "customer.refund", label: "Refund" },
      { id: "customer.chargeback", label: "Chargeback" },
      { id: "customer.search", label: "Search" },
    ],
  },
  {
    id: "security",
    label: "Security Setting",
    icon: Lock,
    children: [
      { id: "security.otp", label: "OTP" },
      { id: "security.signup", label: "Signup" },
      { id: "security.session", label: "Session & Tracking" },
      { id: "security.accountDeletion", label: "Account Deletion" },
    ],
  },
  {
    id: "admin",
    label: "Admin Setting",
    icon: ShieldCheck,
    children: [{ id: "admin.notification", label: "Notifications" }],
  },
  {
    id: "app",
    label: "App Setting",
    icon: Smartphone,
    children: [
      { id: "app.version", label: "Version & Update" },
      { id: "app.support", label: "Support & Features" },
    ],
  },
  {
    id: "storage",
    label: "Storage Setting",
    icon: HardDrive,
    children: [
      { id: "storage.limits", label: "Provider & Limits" },
      { id: "storage.allowed", label: "Allowed File Types" },
      { id: "storage.upload", label: "Upload & Delivery" },
    ],
  },
  // Legal docs are a separate resource (their own create/update/delete
  // endpoints), not fields on the single settings document — so unlike
  // every other leaf here, these two don't go through handleSave/
  // updateSettings at all. See the isLegalSection branch below.
  {
    id: "legal",
    label: "Legal",
    icon: Scale,
    children: [
      { id: "legal.terms", label: "Terms & Conditions" },
      { id: "legal.privacy", label: "Privacy Policy" },
    ],
  },
];

/* -------------------------------------------------------------------------
 * Empty defaults — one per real sub-object, so nothing crashes on a fresh
 * document that's missing a key, and merged with whatever the API returns.
 * ---------------------------------------------------------------------- */
const EMPTY_VOUCHER = { maxOffers: 0, maxImages: 0, minImages: 0, maxDistanceKm: 0 };
const EMPTY_SHOWCASE = {
  maxItemsPerSection: 0,
  maxImagesPerSection: 0,
  maxVideosPerSection: 0,
  minItemsPerSection: 0,
  minSectionsPerBrand: 0,
  maxImageSizeMB: 0,
  maxGifSizeMB: 0,
  maxVideoSizeMB: 0,
  allowedImages: [],
  allowedVideos: [],
  isActive: true,
};
// Onboarding v2 limits (admin doc #100 "Onboarding KYC"). Defaults are the
// server's own, so a document missing a key still shows the real number.
const EMPTY_ONBOARDING = { maxSubCategories: 3, maxKycDocuments: 10, deedVersion: "v1" };
const EMPTY_BRAND_FEATURES = { maxActive: 10 };
const EMPTY_KYC = { reuseDays: 30 };
// Only EXTRA_DAYS is live; WALLET / T_COINS are refused by the server (422).
const EMPTY_UPGRADE_CREDIT = { isEnabled: true, minCurrentPlanMonths: 12, leftoverMode: "EXTRA_DAYS" };
const EMPTY_SUBSCRIPTION = {
  gstPercentage: 18,
  isGstInclusive: false,
  hsnSacCode: "",
  companyName: "",
  companyGstin: "",
  companyAddress: "",
  companyStateCode: "",
  companyState: "",
  currency: "INR",
  allowVendorUpgrade: true,
  allowVendorDowngrade: false,
  allowVendorRenewal: true,
  allowAdminDowngrade: true,
  allowAdminFreeGrant: true,
  gracePeriodDays: 0,
  pendingOrderReuseMinutes: 15,
  expiryJobIntervalMinutes: 60,
  isPromoCodeEnabled: true,
  expiryReminderDays: [],
  reminderJobIntervalMinutes: 180,
  isEmailNotificationEnabled: true,
  isPushNotificationEnabled: true,
  isWhatsAppNotificationEnabled: false,
  isActive: true,
  maxPlanDurationMonths: 180,
  minGatewayAmount: 1,
  upgradeCredit: EMPTY_UPGRADE_CREDIT,
};

const EMPTY_CONVENIENCE_FEE = { isEnabled: true, slabSize: 0, feePerSlab: 0, maxFee: 0, chargeWhenNoOffer: false };
const EMPTY_TAX = { isGstEnabled: false, gstPercentage: 0, isGstInclusive: true, sacCode: "" };
const EMPTY_PROMO_CODE = { isEnabled: true, allowWhenNoOffer: false, allowForGuestPreview: true };
const EMPTY_CLAIM = {
  isEnabled: true,
  allowWhenNoOffer: true,
  maxBillAmount: 0,
  pendingOrderReuseMinutes: 10,
  quoteTtlMinutes: 30,
  allowWhenVendorPlanExpired: false,
  vendorPlanExpiredGraceDays: 0,
  redemptionWindowHours: 24,
  requireVendorVerifiedBank: false,
};
const EMPTY_BRAND_VISIBILITY = { requireShowcase: false };
const EMPTY_CUSTOMER_NOTIFICATION = {
  isEmailNotificationEnabled: true,
  isPushNotificationEnabled: true,
  isWhatsAppNotificationEnabled: false,
};
const EMPTY_INVOICE = { seriesPrefix: "" };
const EMPTY_RESERVE = {
  isEnabled: false,
  percent: 0,
  holdDays: 0,
  riskChargebackCount: 0,
  riskLookbackDays: 0,
  riskMinPayments: 0,
  riskDisputeRatePercent: 0,
  riskPercent: 0,
  maxPercent: 0,
};
const EMPTY_SETTLEMENT = {
  isEnabled: true,
  delayDays: 0,
  payoutBufferHours: 0,
  cycleType: "DAILY",
  requiresAdminApproval: true,
  minPayoutAmount: 0,
  payoutProvider: "MANUAL_BANK",
  commissionPercent: 0,
  reserve: EMPTY_RESERVE,
  newVendorReserveDays: 0,
  notReceivedAlertHours: 0,
  gatewayFeeBearer: "PLATFORM",
};
const EMPTY_REFUND = {
  method: "SOURCE",
  windowHours: 24,
  vendorApprovalHours: 24,
  adminBufferHours: 12,
  onVendorTimeout: "ESCALATE",
  allowPartial: true,
  releasePromoOnRefund: false,
  authorizedAlertMinutes: 30,
  maxOpenRequests: 1,
  maxRejectedPerWindow: 3,
  requestWindowDays: 30,
  bankDetailsReminderHours: [],
  bankDetailsStaleDays: 30,
};
const EMPTY_CHARGEBACK = { writeOffDays: 90, deadlineAlertHours: [] };
const EMPTY_SEARCH = { isEnabled: true, minQueryLength: 2, sectionLimit: 5, historyLimit: 20, popularQueries: [] };

// Store-review numbers' own OTP settings. `null` on a field means "use the
// normal security.otp value" — the server merges, so null is meaningful.
const EMPTY_OTP_REVIEW = { maxVerifyAttempts: 100, ttlSeconds: 300, resendCooldownSeconds: 0, maxPerHour: 100 };
const EMPTY_OTP = {
  resendCooldownSeconds: 60,
  maxPerHour: 5,
  maxVerifyAttempts: 5,
  ttlSeconds: 300,
  review: EMPTY_OTP_REVIEW,
};
const EMPTY_ACCOUNT_DELETION = { graceDays: 30, requireOtpForAll: false };
// 0 on any signup field means "off", never "now" (admin doc #100).
const EMPTY_SIGNUP = {
  pendingAccountDays: 7,
  outletNumberHoldHours: 72,
  outletHoldReminderHours: 24,
  signupAttemptRetentionDays: 180,
};
const SESSION_ROLES = ["CUSTOMER", "VENDOR", "SUB_VENDOR", "ADMIN"];
const SESSION_ROLE_LABEL = { CUSTOMER: "Customer", VENDOR: "Vendor", SUB_VENDOR: "Outlet Manager", ADMIN: "Admin" };
const EMPTY_SESSION = {
  activeWindowDays: 30,
  idleLogoutDays: 0,
  maxLoginAgeDays: { CUSTOMER: 30, VENDOR: 30, SUB_VENDOR: 30, ADMIN: 30 },
};
const EMPTY_TRACKING = { isEnabled: true };

const EMPTY_ADMIN_NOTIFICATION = {
  isEmailNotificationEnabled: true,
  isPushNotificationEnabled: true,
  isWhatsAppNotificationEnabled: false,
  maxRecipientsPerDispatch: 5000,
};

const EMPTY_APP = {
  minVersion: { android: "", ios: "" },
  latestVersion: { android: "", ios: "" },
  minBuild: { android: 0, ios: 0, web: 0 },
  latestBuild: { android: 0, ios: 0, web: 0 },
  forceUpdate: false,
  updateMessage: "",
  storeUrl: { android: "", ios: "" },
  support: { email: "", phone: "", whatsapp: "" },
  features: { promoCodes: true, refunds: true, voucherClaims: true, search: true },
};

const EMPTY_STORAGE = {
  provider: "CLOUDINARY",
  limits: { maxImageSizeMB: 0, maxGifSizeMB: 0, maxVideoSizeMB: 0, maxDocumentSizeMB: 0, maxAudioSizeMB: 0 },
  allowed: { imageTypes: [], gifTypes: [], videoTypes: [], documentTypes: [], audioTypes: [] },
  upload: { presignEnabled: false, presignTtlMinutes: 15, intentTtlMinutes: 60 },
  delivery: { signedUrlTtlMinutes: 5 },
};

function apiToForm(settings) {
  const vendor = settings?.vendor || {};
  const customer = settings?.customer || {};
  const security = settings?.security || {};
  const admin = settings?.admin || {};
  const app = settings?.app || {};
  const storage = settings?.storage || {};
  const settlement = { ...EMPTY_SETTLEMENT, ...(customer.settlement || {}) };
  settlement.reserve = { ...EMPTY_RESERVE, ...(customer.settlement?.reserve || {}) };

  return {
    isActive: Boolean(settings?.isActive),
    vendor: {
      voucher: { ...EMPTY_VOUCHER, ...(vendor.voucher || {}) },
      showcase: { ...EMPTY_SHOWCASE, ...(vendor.showcase || {}) },
      subscription: {
        ...EMPTY_SUBSCRIPTION,
        ...(vendor.subscription || {}),
        upgradeCredit: { ...EMPTY_UPGRADE_CREDIT, ...(vendor.subscription?.upgradeCredit || {}) },
      },
      onboarding: { ...EMPTY_ONBOARDING, ...(vendor.onboarding || {}) },
      brandFeatures: { ...EMPTY_BRAND_FEATURES, ...(vendor.brandFeatures || {}) },
      kyc: { ...EMPTY_KYC, ...(vendor.kyc || {}) },
    },
    customer: {
      convenienceFee: { ...EMPTY_CONVENIENCE_FEE, ...(customer.convenienceFee || {}) },
      tax: { ...EMPTY_TAX, ...(customer.tax || {}) },
      promoCode: { ...EMPTY_PROMO_CODE, ...(customer.promoCode || {}) },
      claim: { ...EMPTY_CLAIM, ...(customer.claim || {}) },
      brandVisibility: { ...EMPTY_BRAND_VISIBILITY, ...(customer.brandVisibility || {}) },
      notification: { ...EMPTY_CUSTOMER_NOTIFICATION, ...(customer.notification || {}) },
      invoice: { ...EMPTY_INVOICE, ...(customer.invoice || {}) },
      settlement,
      refund: { ...EMPTY_REFUND, ...(customer.refund || {}) },
      chargeback: { ...EMPTY_CHARGEBACK, ...(customer.chargeback || {}) },
      search: { ...EMPTY_SEARCH, ...(customer.search || {}) },
    },
    security: {
      otp: {
        ...EMPTY_OTP,
        ...(security.otp || {}),
        review: { ...EMPTY_OTP_REVIEW, ...(security.otp?.review || {}) },
      },
      accountDeletion: { ...EMPTY_ACCOUNT_DELETION, ...(security.accountDeletion || {}) },
      signup: { ...EMPTY_SIGNUP, ...(security.signup || {}) },
      session: {
        ...EMPTY_SESSION,
        ...(security.session || {}),
        maxLoginAgeDays: { ...EMPTY_SESSION.maxLoginAgeDays, ...(security.session?.maxLoginAgeDays || {}) },
      },
      tracking: { ...EMPTY_TRACKING, ...(security.tracking || {}) },
    },
    admin: {
      notification: { ...EMPTY_ADMIN_NOTIFICATION, ...(admin.notification || {}) },
    },
    app: {
      minVersion: { ...EMPTY_APP.minVersion, ...(app.minVersion || {}) },
      latestVersion: { ...EMPTY_APP.latestVersion, ...(app.latestVersion || {}) },
      minBuild: { ...EMPTY_APP.minBuild, ...(app.minBuild || {}) },
      latestBuild: { ...EMPTY_APP.latestBuild, ...(app.latestBuild || {}) },
      forceUpdate: Boolean(app.forceUpdate),
      updateMessage: app.updateMessage || "",
      storeUrl: { ...EMPTY_APP.storeUrl, ...(app.storeUrl || {}) },
      support: { ...EMPTY_APP.support, ...(app.support || {}) },
      features: { ...EMPTY_APP.features, ...(app.features || {}) },
    },
    storage: {
      provider: storage.provider || EMPTY_STORAGE.provider,
      limits: { ...EMPTY_STORAGE.limits, ...(storage.limits || {}) },
      allowed: { ...EMPTY_STORAGE.allowed, ...(storage.allowed || {}) },
      upload: { ...EMPTY_STORAGE.upload, ...(storage.upload || {}) },
      delivery: { ...EMPTY_STORAGE.delivery, ...(storage.delivery || {}) },
    },
    updatedAt: settings?.updatedAt,
    updatedBy: settings?.updatedBy,
  };
}

// Each sidebar leaf maps to exactly one real sub-object path, matching the
// backend's "one partial body per PUT" rule confirmed for vendor.voucher /
// vendor.showcase / vendor.subscription — extended here to every other
// group (customer.*, security.otp, admin.notification) on the same
// assumption. App's two leaves aren't individually confirmed against a
// real PUT yet, so they group App's own real keys defensively; tighten
// this once the actual update contract for `app` is confirmed.
function buildSavePayload(sectionId, form) {

  // These notification fields live inside the real vendor.subscription
  // sub-object (there's no separate vendor.notification path in the API) —
  // shown on their own tab for clarity, but saved as part of subscription.
  if (sectionId === "vendor.notification") return { vendor: { subscription: form.vendor.subscription } };

  // One tab, three small vendor blocks — the server merges each block on its
  // own, so sending them together is one PUT, same as any other tab.
  if (sectionId === "vendor.onboarding") {
    const { onboarding, brandFeatures, kyc } = form.vendor;
    return { vendor: { onboarding, brandFeatures, kyc } };
  }

  // Session rules and the tracking switch share one tab.
  if (sectionId === "security.session") {
    return { security: { session: form.security.session, tracking: form.security.tracking } };
  }

  const [group, key] = sectionId.split(".");

  if (group === "app") {
    if (key === "version") {
      const { minVersion, latestVersion, minBuild, latestBuild, forceUpdate, updateMessage, storeUrl } = form.app;
      return { app: { minVersion, latestVersion, minBuild, latestBuild, forceUpdate, updateMessage, storeUrl } };
    }
    const { support, features } = form.app;
    return { app: { support, features } };
  }

  // Storage's real shape doesn't split 1:1 by tab id either — "limits"
  // shows provider alongside the size ceilings, and "upload" shows the
  // upload/delivery sub-objects together.
  if (group === "storage") {
    if (key === "limits") return { storage: { provider: form.storage.provider, limits: form.storage.limits } };
    if (key === "allowed") return { storage: { allowed: form.storage.allowed } };
    return { storage: { upload: form.storage.upload, delivery: form.storage.delivery } };
  }

  return { [group]: { [key]: form[group][key] } };
}

// Range checks for the v1.12 fields (guide §4). The server is still the
// authority — its 422 message is shown as-is — this just catches the
// obvious slip before a round trip.
function checkRange(label, value, min, max, { nullable = false } = {}) {
  if (value === null || value === undefined || value === "") {
    return nullable ? "" : `${label} is required.`;
  }
  if (!Number.isInteger(value)) return `${label} must be a whole number.`;
  if (value < min || value > max) return `${label} must be between ${min} and ${max}.`;
  return "";
}

// For fields the server only floors (no upper limit) — onboarding limits,
// signup timings.
function checkMin(label, value, min) {
  if (value === null || value === undefined || value === "") return `${label} is required.`;
  if (!Number.isInteger(value)) return `${label} must be a whole number.`;
  if (value < min) return `${label} cannot be below ${min}.`;
  return "";
}

function validateSection(sectionId, form) {
  const errors = [];
  if (sectionId === "security.otp") {
    const o = form.security.otp;
    errors.push(
      checkRange("Resend cooldown", o.resendCooldownSeconds, 0, 3600),
      checkRange("Max per hour", o.maxPerHour, 1, 100),
      checkRange("Max verify attempts", o.maxVerifyAttempts, 1, 100),
      checkRange("Code lifetime", o.ttlSeconds, 120, 1500),
      checkRange("Review max verify attempts", o.review.maxVerifyAttempts, 1, 100, { nullable: true }),
      checkRange("Review code lifetime", o.review.ttlSeconds, 120, 1500, { nullable: true }),
      checkRange("Review resend cooldown", o.review.resendCooldownSeconds, 0, 3600, { nullable: true }),
      checkRange("Review max per hour", o.review.maxPerHour, 1, 100, { nullable: true }),
    );
  }
  if (sectionId === "security.accountDeletion") {
    errors.push(checkRange("Grace period", form.security.accountDeletion.graceDays, 1, 1095));
  }
  if (sectionId === "vendor.subscription") {
    const s = form.vendor.subscription;
    errors.push(
      checkRange("Max plan duration", s.maxPlanDurationMonths, 1, 600),
      checkRange("Credit minimum plan length", s.upgradeCredit.minCurrentPlanMonths, 0, 600),
    );
    if (!(s.minGatewayAmount >= 0 && s.minGatewayAmount <= 100)) {
      errors.push("Min gateway amount must be between ₹0 and ₹100.");
    }
  }
  if (sectionId === "vendor.onboarding") {
    const deed = (form.vendor.onboarding.deedVersion || "").trim();
    errors.push(
      checkMin("Max subcategories", form.vendor.onboarding.maxSubCategories, 1),
      checkMin("Max KYC documents", form.vendor.onboarding.maxKycDocuments, 1),
      deed.length < 1 || deed.length > 40 ? "Deed version must be 1–40 characters." : "",
      checkMin("Max active features", form.vendor.brandFeatures.maxActive, 1),
      checkMin("KYC result reuse", form.vendor.kyc.reuseDays, 0),
    );
  }
  if (sectionId === "security.signup") {
    const s = form.security.signup;
    errors.push(
      checkMin("Pending account cleanup", s.pendingAccountDays, 0),
      checkMin("Outlet number hold", s.outletNumberHoldHours, 0),
      checkMin("Hold reminder", s.outletHoldReminderHours, 0),
      checkMin("Signup audit retention", s.signupAttemptRetentionDays, 0),
    );
  }
  if (sectionId === "security.session") {
    const s = form.security.session;
    errors.push(
      checkRange("Active window", s.activeWindowDays, 1, 365),
      checkRange("Idle logout", s.idleLogoutDays, 0, 365),
      ...SESSION_ROLES.map((r) => checkRange(`${SESSION_ROLE_LABEL[r]} max login age`, s.maxLoginAgeDays[r], 1, 365)),
    );
  }
  if (sectionId === "app.version") {
    ["minBuild", "latestBuild"].forEach((k) =>
      ["android", "ios", "web"].forEach((p) =>
        errors.push(checkRange(`${k} ${p}`, form.app[k][p], 0, 2000000000)),
      ),
    );
    if (!form.app.storeUrl.android.trim() || !form.app.storeUrl.ios.trim()) {
      errors.push("Store URLs (Android and iOS) cannot be empty — the update button opens them.");
    }
    if ((form.app.updateMessage || "").length > 300) errors.push("Update message cannot exceed 300 characters.");
  }
  return errors.filter(Boolean)[0] || "";
}

/* -------------------------------------------------------------------------
 * Saves that hit live users within ~30 seconds (the server's settings cache)
 * and can't be taken back for the people already affected: turning on a
 * brand-hiding switch, or shortening how long a login lasts. Compared with
 * the last saved copy, so only the risky direction asks — turning a switch
 * off, or raising a limit, saves straight away.
 * ---------------------------------------------------------------------- */
function riskOfSave(sectionId, form, saved) {
  if (
    sectionId === "customer.claim" &&
    form.customer.claim.requireVendorVerifiedBank &&
    !saved.customer.claim.requireVendorVerifiedBank
  ) {
    return {
      title: "Hide brands without a verified bank?",
      description:
        "Every brand whose bank is not verified loses its vouchers from customer listings, and new claims are refused. This reaches every server within 30 seconds. Turn it on in production only after the bank report is clean.",
      confirmLabel: "Turn on",
    };
  }
  if (
    sectionId === "customer.brandVisibility" &&
    form.customer.brandVisibility.requireShowcase &&
    !saved.customer.brandVisibility.requireShowcase
  ) {
    return {
      title: "Hide brands without an album?",
      description: `Every brand with no customer-visible album (visible, active, at least ${form.vendor.showcase.minItemsPerSection} photos or videos) disappears from the customer app, with its vouchers. This reaches every server within 30 seconds. Run the visibility report first.`,
      confirmLabel: "Turn on",
    };
  }
  if (sectionId === "security.session") {
    const now = form.security.session;
    const before = saved.security.session;
    const lowered = SESSION_ROLES.filter((r) => now.maxLoginAgeDays[r] < before.maxLoginAgeDays[r]);
    const idleTightened = now.idleLogoutDays > 0 && (before.idleLogoutDays === 0 || now.idleLogoutDays < before.idleLogoutDays);
    if (lowered.length || idleTightened) {
      const parts = [];
      if (lowered.length) {
        parts.push(
          `${lowered.map((r) => SESSION_ROLE_LABEL[r]).join(", ")}: everyone whose login is older than the new limit is signed out on their next request.`,
        );
      }
      if (idleTightened) parts.push(`Anyone idle for ${now.idleLogoutDays} days or more is signed out.`);
      if (lowered.includes("ADMIN")) parts.push("This can include you.");
      parts.push("Signing in again works straight away.");
      return { title: "Sign people out?", description: parts.join(" "), confirmLabel: "Save and sign out" };
    }
  }
  return null;
}

/* -------------------------------------------------------------------------
 * A removable-chip list editor for string arrays (mime types, popular
 * search queries, ...).
 * ---------------------------------------------------------------------- */
function TagListEditor({ label, values, onChange, placeholder }) {
  const [draft, setDraft] = useState("");

  const addTag = () => {
    const v = draft.trim();
    if (!v || values.includes(v)) {
      setDraft("");
      return;
    }
    onChange([...values, v]);
    setDraft("");
  };

  const removeTag = (v) => onChange(values.filter((t) => t !== v));

  return (
    <div>
      <label className="mb-1.5 block text-[12.5px] font-medium text-neutral-700 dark:text-neutral-300">{label}</label>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {values.map((v) => (
          <span
            key={v}
            className="flex items-center gap-1.5 rounded-full bg-neutral-200 px-2.5 py-1 text-[11.5px] font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
          >
            {v}
            <button
              type="button"
              onClick={() => removeTag(v)}
              aria-label={`Remove ${v}`}
              className="text-neutral-500 hover:text-red-400"
            >
              <X size={11} />
            </button>
          </span>
        ))}
        {values.length === 0 && <span className="text-[12px] text-neutral-600">None set yet.</span>}
      </div>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addTag();
            }
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-[13px] text-neutral-800 placeholder:text-neutral-600 focus:border-emerald-400/60 focus:outline-none focus:ring-1 focus:ring-emerald-400/60 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200"
        />
        <button
          type="button"
          onClick={addTag}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-neutral-200 px-3 text-[12.5px] font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
        >
          <Plus size={13} /> Add
        </button>
      </div>
    </div>
  );
}

// Same chip-list editor as above, but for arrays of numbers (reminder
// hour/day offsets) — values are typed as plain numbers, not strings.
function NumberListEditor({ label, values, onChange, placeholder }) {
  const [draft, setDraft] = useState("");

  const addValue = () => {
    const n = Number(draft);
    if (draft.trim() === "" || Number.isNaN(n) || values.includes(n)) {
      setDraft("");
      return;
    }
    onChange([...values, n]);
    setDraft("");
  };

  const removeValue = (n) => onChange(values.filter((v) => v !== n));

  return (
    <div>
      <label className="mb-1.5 block text-[12.5px] font-medium text-neutral-700 dark:text-neutral-300">{label}</label>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {values.map((v) => (
          <span
            key={v}
            className="flex items-center gap-1.5 rounded-full bg-neutral-200 px-2.5 py-1 text-[11.5px] font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
          >
            {v}
            <button
              type="button"
              onClick={() => removeValue(v)}
              aria-label={`Remove ${v}`}
              className="text-neutral-500 hover:text-red-400"
            >
              <X size={11} />
            </button>
          </span>
        ))}
        {values.length === 0 && <span className="text-[12px] text-neutral-600">None set yet.</span>}
      </div>
      <div className="flex gap-2">
        <input
          type="number"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addValue();
            }
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-[13px] text-neutral-800 placeholder:text-neutral-600 focus:border-emerald-400/60 focus:outline-none focus:ring-1 focus:ring-emerald-400/60 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200"
        />
        <button
          type="button"
          onClick={addValue}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-neutral-200 px-3 text-[12.5px] font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
        >
          <Plus size={13} /> Add
        </button>
      </div>
    </div>
  );
}

function TextField({ label, value, onChange, placeholder, textarea = false }) {
  const sharedClass =
    "w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-[13px] text-neutral-800 placeholder:text-neutral-600 focus:border-emerald-400/60 focus:outline-none focus:ring-1 focus:ring-emerald-400/60 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200";
  return (
    <div>
      <label className="mb-1.5 block text-[12.5px] font-medium text-neutral-700 dark:text-neutral-300">{label}</label>
      {textarea ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          placeholder={placeholder}
          className={`resize-none ${sharedClass}`}
        />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={sharedClass} />
      )}
    </div>
  );
}

// A real sliding switch (track + knob) instead of a static "On"/"Off"
// text pill — click-to-toggle, visually unmistakable as a toggle.
function ToggleField({ label, checked, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-left transition-colors hover:border-emerald-400/40 dark:border-neutral-800 dark:bg-neutral-950"
    >
      <span className="text-[12.5px] font-medium text-neutral-700 dark:text-neutral-300">{label}</span>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-emerald-400" : "bg-neutral-300 dark:bg-neutral-700"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-4.5" : "translate-x-1"
          }`}
        />
      </span>
    </button>
  );
}

function NumberField({ label, value, onChange, suffix, disabled = false, hint }) {
  return (
    <div>
      <label className="mb-1.5 block text-[12.5px] font-medium text-neutral-700 dark:text-neutral-300">{label}</label>
      <div
        className={`flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 focus-within:border-emerald-400/60 focus-within:ring-1 focus-within:ring-emerald-400/60 dark:border-neutral-800 dark:bg-neutral-950 ${
          disabled ? "opacity-60" : ""
        }`}
      >
        <input
          type="number"
          min={0}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value) || 0)}
          className="w-full bg-transparent text-[13.5px] text-neutral-800 focus:outline-none disabled:cursor-not-allowed dark:text-neutral-200"
        />
        {suffix && <span className="shrink-0 text-[11.5px] text-neutral-500">{suffix}</span>}
      </div>
      {hint && <p className="mt-1 text-[10.5px] text-neutral-500">{hint}</p>}
    </div>
  );
}

// Number input where an empty box means `null` ("use the normal value") —
// used by security.otp.review, where null is a real, meaningful setting.
function NullableNumberField({ label, value, onChange, suffix, hint, placeholder }) {
  return (
    <div>
      <label className="mb-1.5 block text-[12.5px] font-medium text-neutral-700 dark:text-neutral-300">{label}</label>
      <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 focus-within:border-emerald-400/60 focus-within:ring-1 focus-within:ring-emerald-400/60 dark:border-neutral-800 dark:bg-neutral-950">
        <input
          type="number"
          min={0}
          value={value ?? ""}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          className="w-full bg-transparent text-[13.5px] text-neutral-800 placeholder:text-neutral-500 focus:outline-none dark:text-neutral-200"
        />
        {suffix && <span className="shrink-0 text-[11.5px] text-neutral-500">{suffix}</span>}
      </div>
      {hint && <p className="mt-1 text-[10.5px] text-neutral-500">{hint}</p>}
    </div>
  );
}

// A real dropdown for fields the backend validator restricts to a fixed
// enum — free text on these would just 422 on save.
function SelectField({ label, value, options, onChange }) {
  return (
    <div>
      <label className="mb-1.5 block text-[12.5px] font-medium text-neutral-700 dark:text-neutral-300">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-[13px] text-neutral-800 focus:border-emerald-400/60 focus:outline-none focus:ring-1 focus:ring-emerald-400/60 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </div>
  );
}

// Card wrapper — every leaf section is one or more of these stacked.
function Card({ title, right, children }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:bg-neutral-900 dark:shadow-black/20">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-[11.5px] font-semibold uppercase tracking-wide text-neutral-500">{title}</p>
        {right}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
 * Main page — a nested left-hand section tree + a right content panel;
 * each leaf section saves only its own real sub-object.
 * ---------------------------------------------------------------------- */

export default function Settings() {
  const queryClient = useQueryClient();
  const settingsQuery = useSettings();
  const [form, setForm] = useState(null);
  const loading = settingsQuery.isPending;
  const loadError = settingsQuery.error?.message ?? "";

  // Prefill the form ONCE, when the settings first arrive (set during
  // render, React's "adjust state on new data" pattern). Background
  // refetches — window focus, the interceptor after any settings write —
  // must not overwrite what the admin is typing.
  if (settingsQuery.data && form === null) {
    setForm(apiToForm(settingsQuery.data?.data ?? settingsQuery.data));
  }

  const [activeSection, setActiveSection] = useState("appearance");
  const [expandedGroup, setExpandedGroup] = useState(null);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedSection, setSavedSection] = useState("");
  // { title, description, confirmLabel } while a risky save waits for "Are you sure?".
  const [pendingRisk, setPendingRisk] = useState(null);

  const setVendorField = (section, field, value) =>
    setForm((prev) => ({ ...prev, vendor: { ...prev.vendor, [section]: { ...prev.vendor[section], [field]: value } } }));
  const setCustomerField = (section, field, value) =>
    setForm((prev) => ({ ...prev, customer: { ...prev.customer, [section]: { ...prev.customer[section], [field]: value } } }));
  const setReserveField = (field, value) =>
    setForm((prev) => ({
      ...prev,
      customer: {
        ...prev.customer,
        settlement: { ...prev.customer.settlement, reserve: { ...prev.customer.settlement.reserve, [field]: value } },
      },
    }));
  const setSecurityField = (section, field, value) =>
    setForm((prev) => ({ ...prev, security: { ...prev.security, [section]: { ...prev.security[section], [field]: value } } }));
  const setAdminField = (section, field, value) =>
    setForm((prev) => ({ ...prev, admin: { ...prev.admin, [section]: { ...prev.admin[section], [field]: value } } }));
  const setAppField = (section, field, value) =>
    setForm((prev) => ({ ...prev, app: { ...prev.app, [section]: { ...prev.app[section], [field]: value } } }));
  const setAppTopField = (field, value) => setForm((prev) => ({ ...prev, app: { ...prev.app, [field]: value } }));
  const setStorageField = (section, field, value) =>
    setForm((prev) => ({ ...prev, storage: { ...prev.storage, [section]: { ...prev.storage[section], [field]: value } } }));
  const setStorageTopField = (field, value) => setForm((prev) => ({ ...prev, storage: { ...prev.storage, [field]: value } }));

  const selectSection = (id) => {
    setActiveSection(id);
    setSaveError("");
    setSavedSection("");
  };

  const handleSave = () => {
    setSaveError("");
    setSavedSection("");
    const clientError = validateSection(activeSection, form);
    if (clientError) {
      setSaveError(clientError);
      return;
    }
    const saved = settingsQuery.data ? apiToForm(settingsQuery.data?.data ?? settingsQuery.data) : null;
    const risk = saved ? riskOfSave(activeSection, form, saved) : null;
    if (risk) {
      setPendingRisk(risk);
      return;
    }
    runSave();
  };

  const runSave = async () => {
    setSaving(true);
    try {
      await updateSettings(buildSavePayload(activeSection, form));
      setSavedSection(activeSection);
      // Re-sync the form with the server's saved copy, as before. The
      // interceptor already invalidated ["settings"], so this joins that
      // refetch rather than sending a second request. If it fails, the
      // admin's own (just saved) values simply stay on screen.
      queryClient
        .query(settingsQueryOptions())
        .then((res) => setForm(apiToForm(res?.data ?? res)))
        .catch(() => {});
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Resolve the active leaf's display label ("Customer Setting — Tax") for
  // the header, and its parent group's icon.
  const activeGroup = SECTIONS.find((s) => s.id === activeSection || s.children?.some((c) => c.id === activeSection));
  const activeChild = activeGroup?.children?.find((c) => c.id === activeSection);
  const headerLabel = activeChild ? `${activeGroup.label} — ${activeChild.label}` : activeGroup?.label || "";
  const isLegalSection = activeSection === "legal.terms" || activeSection === "legal.privacy";
  // Sections that don't go through the page-level Save / updateSettings:
  // Legal (own create/update modal) and Appearance (applies instantly,
  // saved per device).
  const isLocalOnlySection = isLegalSection || activeSection === "appearance";

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="w-full">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">Settings</h1>
          <p className="mt-1 text-[13px] text-neutral-500">
            Platform-wide configuration — each section below saves independently.
          </p>
        </div>

        {loading && (
          <Loader label="Loading settings…" />
        )}

        {!loading && loadError && (
          <div className="rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:bg-neutral-900 dark:shadow-black/20">
            <EmptyState
              tone="error"
              icon="error"
              title="Couldn't load settings"
              description={loadError}
              action={{ label: "Try again", icon: RefreshCw, onClick: () => settingsQuery.refetch() }}
            />
          </div>
        )}

        {!loading && !loadError && form && (
          <div className="flex flex-col gap-5 md:flex-row">
            {/* Left: nested section nav — switches to a side-by-side
                layout starting at the md breakpoint (768px) instead of lg
                (1024px), so typical tablet/laptop widths get the compact
                2-column view instead of the whole nav tree stacking above
                the content and pushing it off-screen. */}
            <div className="shrink-0 md:w-64">
              <div className="max-h-[70vh] space-y-1 overflow-y-auto rounded-2xl bg-white p-2 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:bg-neutral-900 dark:shadow-black/20 md:sticky md:top-6 md:max-h-[calc(100vh-3rem)]">
                {SECTIONS.map((s) => {
                  const hasChildren = Boolean(s.children?.length);
                  const isExpanded = expandedGroup === s.id;
                  const isSelfActive = activeSection === s.id;
                  const isParentActive = hasChildren && s.children.some((c) => c.id === activeSection);

                  return (
                    <div key={s.id}>
                      <button
                        onClick={() => {
                          if (hasChildren) {
                            setExpandedGroup((prev) => (prev === s.id ? null : s.id));
                            if (!isParentActive) selectSection(s.children[0].id);
                          } else {
                            selectSection(s.id);
                          }
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors ${
                          isSelfActive || isParentActive
                            ? "bg-emerald-400 text-neutral-950"
                            : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                        }`}
                      >
                        <s.icon size={16} className="shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{s.label}</span>
                        {hasChildren && (
                          <ChevronDown
                            size={14}
                            className={`shrink-0 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                          />
                        )}
                      </button>

                      {hasChildren && isExpanded && (
                        <div className="ml-3 mt-1 space-y-0.5 border-l border-neutral-200 pl-3 dark:border-neutral-800">
                          {s.children.map((c) => (
                            <button
                              key={c.id}
                              onClick={() => selectSection(c.id)}
                              className={`block w-full rounded-lg px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                                activeSection === c.id
                                  ? "bg-emerald-400/10 text-emerald-600 dark:text-emerald-400"
                                  : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                              }`}
                            >
                              {c.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: active leaf's content */}
            <div className="min-w-0 flex-1 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-[15px] font-semibold text-neutral-900 dark:text-neutral-50">{headerLabel}</h2>
                {/* Legal docs save through their own Add/Edit modal (each
                    document is its own create/update call), not the
                    single settings-document PUT every other leaf here
                    shares — so this page-level Save button doesn't apply. */}
                {!isLocalOnlySection && (
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-emerald-400 px-4 text-[13.5px] font-semibold text-neutral-950 transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                    {saving ? "Saving…" : "Save"}
                  </button>
                )}
              </div>

              {!isLocalOnlySection && saveError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-[12.5px] text-red-600 dark:text-red-400">
                  <AlertTriangle size={14} className="shrink-0" />
                  {saveError}
                </div>
              )}
              {!isLocalOnlySection && savedSection === activeSection && !saving && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/5 px-4 py-3 text-[12.5px] text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 size={14} className="shrink-0" />
                  {headerLabel} saved.
                </div>
              )}

              {/* ---------------- Appearance ---------------- */}
              {activeSection === "appearance" && <AppearanceThemePicker />}

              {/* ---------------- Legal ---------------- */}
              {activeSection === "legal.terms" && <LegalDocsPanel kind="terms" />}
              {activeSection === "legal.privacy" && <LegalDocsPanel kind="privacy" />}

              {/* ---------------- Vendor > Voucher ---------------- */}
              {activeSection === "vendor.voucher" && (
                <Card title="Vendor Voucher Limits">
                  <NumberField
                    label="Max Offers"
                    value={form.vendor.voucher.maxOffers}
                    onChange={(v) => setVendorField("voucher", "maxOffers", v)}
                    suffix="per voucher"
                  />
                  <NumberField
                    label="Max Images"
                    value={form.vendor.voucher.maxImages}
                    onChange={(v) => setVendorField("voucher", "maxImages", v)}
                    suffix="per voucher"
                  />
                  <NumberField
                    label="Min Images"
                    value={form.vendor.voucher.minImages}
                    onChange={(v) => setVendorField("voucher", "minImages", v)}
                    suffix="per voucher"
                    hint="Required before a voucher can be published. Must stay ≤ Max Images."
                  />
                  <NumberField
                    label="Max Distance"
                    value={form.vendor.voucher.maxDistanceKm}
                    onChange={(v) => setVendorField("voucher", "maxDistanceKm", v)}
                    suffix="km"
                  />
                </Card>
              )}

              {/* ---------------- Vendor > Showcase ---------------- */}
              {activeSection === "vendor.showcase" && (
                <div className="space-y-4">
                  <Card
                    title="Vendor Showcase Limits"
                    right={
                      <button
                        type="button"
                        onClick={() => setVendorField("showcase", "isActive", !form.vendor.showcase.isActive)}
                        aria-pressed={form.vendor.showcase.isActive}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                          form.vendor.showcase.isActive
                            ? "bg-emerald-400/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-neutral-200 text-neutral-500 dark:bg-neutral-700/40 dark:text-neutral-400"
                        }`}
                      >
                        Showcase {form.vendor.showcase.isActive ? "Enabled" : "Disabled"}
                      </button>
                    }
                  >
                    <NumberField
                      label="Max Items / Section"
                      value={form.vendor.showcase.maxItemsPerSection}
                      onChange={(v) => setVendorField("showcase", "maxItemsPerSection", v)}
                    />
                    <NumberField
                      label="Min Items / Section"
                      value={form.vendor.showcase.minItemsPerSection}
                      onChange={(v) => setVendorField("showcase", "minItemsPerSection", v)}
                      hint="A section below this drops out of the customer's view immediately on save."
                    />
                    <NumberField
                      label="Min Sections / Brand"
                      value={form.vendor.showcase.minSectionsPerBrand}
                      onChange={(v) => setVendorField("showcase", "minSectionsPerBrand", v)}
                    />
                    <NumberField
                      label="Max Images / Section"
                      value={form.vendor.showcase.maxImagesPerSection}
                      onChange={(v) => setVendorField("showcase", "maxImagesPerSection", v)}
                    />
                    <NumberField
                      label="Max Videos / Section"
                      value={form.vendor.showcase.maxVideosPerSection}
                      onChange={(v) => setVendorField("showcase", "maxVideosPerSection", v)}
                    />
                    <NumberField
                      label="Max Image Size"
                      value={form.vendor.showcase.maxImageSizeMB}
                      onChange={(v) => setVendorField("showcase", "maxImageSizeMB", v)}
                      suffix="MB"
                      hint="Must stay ≤ Storage Setting's own image ceiling."
                    />
                    <NumberField
                      label="Max GIF Size"
                      value={form.vendor.showcase.maxGifSizeMB}
                      onChange={(v) => setVendorField("showcase", "maxGifSizeMB", v)}
                      suffix="MB"
                    />
                    <NumberField
                      label="Max Video Size"
                      value={form.vendor.showcase.maxVideoSizeMB}
                      onChange={(v) => setVendorField("showcase", "maxVideoSizeMB", v)}
                      suffix="MB"
                      hint="Must stay ≤ Storage Setting's own video ceiling."
                    />
                  </Card>

                  <div className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:bg-neutral-900 dark:shadow-black/20">
                    <p className="mb-4 text-[11.5px] font-semibold uppercase tracking-wide text-neutral-500">
                      Allowed Media Types
                    </p>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      <TagListEditor
                        label="Allowed Images"
                        values={form.vendor.showcase.allowedImages}
                        onChange={(v) => setVendorField("showcase", "allowedImages", v)}
                        placeholder="e.g. image/png"
                      />
                      <TagListEditor
                        label="Allowed Videos"
                        values={form.vendor.showcase.allowedVideos}
                        onChange={(v) => setVendorField("showcase", "allowedVideos", v)}
                        placeholder="e.g. video/mp4"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ---------------- Vendor > Onboarding & KYC ---------------- */}
              {activeSection === "vendor.onboarding" && (
                <div className="space-y-4">
                  <Card title="Onboarding">
                    <NumberField
                      label="Max Subcategories"
                      value={form.vendor.onboarding.maxSubCategories}
                      onChange={(v) => setVendorField("onboarding", "maxSubCategories", v)}
                      suffix="per brand"
                      hint="At least 1. Default 3."
                    />
                    <NumberField
                      label="Max KYC Documents"
                      value={form.vendor.onboarding.maxKycDocuments}
                      onChange={(v) => setVendorField("onboarding", "maxKycDocuments", v)}
                      suffix="per brand"
                      hint="At least 1. Default 10."
                    />
                    <TextField
                      label="Partnership Deed Version"
                      value={form.vendor.onboarding.deedVersion}
                      onChange={(v) => setVendorField("onboarding", "deedVersion", v)}
                      placeholder="e.g. v1"
                    />
                  </Card>
                  <Card title="Brand Features & KYC">
                    <NumberField
                      label="Max Active Features"
                      value={form.vendor.brandFeatures.maxActive}
                      onChange={(v) => setVendorField("brandFeatures", "maxActive", v)}
                      suffix="per brand"
                      hint="At least 1. Default 10."
                    />
                    <NumberField
                      label="KYC Result Reuse"
                      value={form.vendor.kyc.reuseDays}
                      onChange={(v) => setVendorField("kyc", "reuseDays", v)}
                      suffix="days"
                      hint="0 = never reuse. Default 30."
                    />
                  </Card>
                  <div className="space-y-1.5 px-1 text-[11px] normal-case text-neutral-500">
                    <p>
                      Subcategories: how many a brand can pick inside its category. KYC documents: business documents only —
                      the owner&apos;s ID is not counted.
                    </p>
                    <p>
                      Lowering a limit never removes what a brand already has; it applies the next time the brand saves.
                    </p>
                    <p>
                      Deed version is written on every new acceptance. Changing it does not ask anyone to accept again.
                    </p>
                    <p>
                      KYC result reuse: a brand verifying the same PAN, GSTIN or bank account again within this many days
                      reuses its last verified result instead of a new paid call. 0 makes every verify a paid call.
                    </p>
                  </div>
                </div>
              )}

              {/* ---------------- Vendor > Subscription ---------------- */}
              {activeSection === "vendor.subscription" && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:bg-neutral-900 dark:shadow-black/20">
                    <p className="mb-4 text-[11.5px] font-semibold uppercase tracking-wide text-neutral-500">
                      Company &amp; Tax Details
                    </p>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <TextField
                        label="Company Name"
                        value={form.vendor.subscription.companyName}
                        onChange={(v) => setVendorField("subscription", "companyName", v)}
                        placeholder="e.g. Trydood Retail Private Limited"
                      />
                      <TextField
                        label="Company GSTIN"
                        value={form.vendor.subscription.companyGstin}
                        onChange={(v) => setVendorField("subscription", "companyGstin", v)}
                        placeholder="e.g. 33AAKCT3750N1ZB"
                      />
                      <TextField
                        label="Company State"
                        value={form.vendor.subscription.companyState}
                        onChange={(v) => setVendorField("subscription", "companyState", v)}
                        placeholder="e.g. Tamil Nadu"
                      />
                      <TextField
                        label="Company State Code"
                        value={form.vendor.subscription.companyStateCode}
                        onChange={(v) => setVendorField("subscription", "companyStateCode", v)}
                        placeholder="e.g. 33"
                      />
                      <TextField
                        label="HSN/SAC Code"
                        value={form.vendor.subscription.hsnSacCode}
                        onChange={(v) => setVendorField("subscription", "hsnSacCode", v)}
                        placeholder="e.g. 998315"
                      />
                      <SelectField
                        label="Currency"
                        value={form.vendor.subscription.currency}
                        options={["INR"]}
                        onChange={(v) => setVendorField("subscription", "currency", v)}
                      />
                      <NumberField
                        label="GST Percentage"
                        value={form.vendor.subscription.gstPercentage}
                        onChange={(v) => setVendorField("subscription", "gstPercentage", v)}
                        suffix="%"
                      />
                    </div>
                    <div className="mt-4">
                      <TextField
                        label="Company Address"
                        value={form.vendor.subscription.companyAddress}
                        onChange={(v) => setVendorField("subscription", "companyAddress", v)}
                        placeholder="Full registered company address"
                        textarea
                      />
                    </div>
                    <div className="mt-4">
                      <ToggleField
                        label="GST Inclusive Pricing"
                        checked={form.vendor.subscription.isGstInclusive}
                        onChange={(v) => setVendorField("subscription", "isGstInclusive", v)}
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:bg-neutral-900 dark:shadow-black/20">
                    <p className="mb-4 text-[11.5px] font-semibold uppercase tracking-wide text-neutral-500">
                      Permissions
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <ToggleField
                        label="Vendor Can Upgrade"
                        checked={form.vendor.subscription.allowVendorUpgrade}
                        onChange={(v) => setVendorField("subscription", "allowVendorUpgrade", v)}
                      />
                      <ToggleField
                        label="Vendor Can Downgrade"
                        checked={form.vendor.subscription.allowVendorDowngrade}
                        onChange={(v) => setVendorField("subscription", "allowVendorDowngrade", v)}
                      />
                      <ToggleField
                        label="Vendor Can Renew"
                        checked={form.vendor.subscription.allowVendorRenewal}
                        onChange={(v) => setVendorField("subscription", "allowVendorRenewal", v)}
                      />
                      <ToggleField
                        label="Admin Can Downgrade"
                        checked={form.vendor.subscription.allowAdminDowngrade}
                        onChange={(v) => setVendorField("subscription", "allowAdminDowngrade", v)}
                      />
                      <ToggleField
                        label="Admin Can Free-Grant"
                        checked={form.vendor.subscription.allowAdminFreeGrant}
                        onChange={(v) => setVendorField("subscription", "allowAdminFreeGrant", v)}
                      />
                      <ToggleField
                        label="Subscription Module Active"
                        checked={form.vendor.subscription.isActive}
                        onChange={(v) => setVendorField("subscription", "isActive", v)}
                      />
                    </div>
                  </div>

                  <Card title="Lifecycle & Timing">
                    <NumberField
                      label="Grace Period"
                      value={form.vendor.subscription.gracePeriodDays}
                      onChange={(v) => setVendorField("subscription", "gracePeriodDays", v)}
                      suffix="days"
                    />
                    <NumberField
                      label="Pending Order Reuse"
                      value={form.vendor.subscription.pendingOrderReuseMinutes}
                      onChange={(v) => setVendorField("subscription", "pendingOrderReuseMinutes", v)}
                      suffix="minutes"
                    />
                    <NumberField
                      label="Expiry Job Interval"
                      value={form.vendor.subscription.expiryJobIntervalMinutes}
                      onChange={(v) => setVendorField("subscription", "expiryJobIntervalMinutes", v)}
                      suffix="minutes"
                    />
                    <NumberField
                      label="Reminder Job Interval"
                      value={form.vendor.subscription.reminderJobIntervalMinutes}
                      onChange={(v) => setVendorField("subscription", "reminderJobIntervalMinutes", v)}
                      suffix="minutes"
                    />
                    <div className="sm:col-span-3">
                      <ToggleField
                        label="Promo Codes Enabled"
                        checked={form.vendor.subscription.isPromoCodeEnabled}
                        onChange={(v) => setVendorField("subscription", "isPromoCodeEnabled", v)}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <NumberListEditor
                        label="Expiry Reminder Days"
                        values={form.vendor.subscription.expiryReminderDays}
                        onChange={(v) => setVendorField("subscription", "expiryReminderDays", v)}
                        placeholder="e.g. 7"
                      />
                    </div>
                  </Card>

                  <Card title="Plan Length & Upgrade Credit">
                    <NumberField
                      label="Max Plan Duration"
                      value={form.vendor.subscription.maxPlanDurationMonths}
                      onChange={(v) => setVendorField("subscription", "maxPlanDurationMonths", v)}
                      suffix="months"
                      hint="1–600. Default 180 (15 years)."
                    />
                    <NumberField
                      label="Min Gateway Amount"
                      value={form.vendor.subscription.minGatewayAmount}
                      onChange={(v) => setVendorField("subscription", "minGatewayAmount", v)}
                      suffix="₹"
                      hint="0–100. Default ₹1."
                    />
                    <NumberField
                      label="Credit: Min Plan Length"
                      value={form.vendor.subscription.upgradeCredit.minCurrentPlanMonths}
                      onChange={(v) =>
                        setVendorField("subscription", "upgradeCredit", {
                          ...form.vendor.subscription.upgradeCredit,
                          minCurrentPlanMonths: v,
                        })
                      }
                      suffix="months"
                      hint="0–600. Default 12."
                    />
                    <ToggleField
                      label="Upgrade Credit Enabled"
                      checked={form.vendor.subscription.upgradeCredit.isEnabled}
                      onChange={(v) =>
                        setVendorField("subscription", "upgradeCredit", { ...form.vendor.subscription.upgradeCredit, isEnabled: v })
                      }
                    />
                    <SelectField
                      label="Leftover Credit"
                      value={form.vendor.subscription.upgradeCredit.leftoverMode}
                      options={["EXTRA_DAYS"]}
                      onChange={(v) =>
                        setVendorField("subscription", "upgradeCredit", { ...form.vendor.subscription.upgradeCredit, leftoverMode: v })
                      }
                    />
                    <div className="space-y-1.5 text-[10.5px] normal-case text-neutral-500 sm:col-span-3">
                      <p>
                        Max plan duration: the longest plan that can be created or granted. Lowering it does not change
                        terms already sold.
                      </p>
                      <p>
                        Min gateway amount: a bill below this is rounded to ₹0 and settles without Razorpay.
                      </p>
                      <p>
                        Upgrade credit: when a plan is replaced early, its unused paid value comes off the new bill (after
                        promo, before GST). A plan shorter than the minimum length gets no credit. Leftover credit becomes
                        extra days on the new plan — wallet and T-coins are not live yet.
                      </p>
                    </div>
                  </Card>
                </div>
              )}

              {/* ---------------- Vendor > Notification ---------------- */}
              {activeSection === "vendor.notification" && (
                <Card title="Notifications">
                  <ToggleField
                    label="Email Notifications"
                    checked={form.vendor.subscription.isEmailNotificationEnabled}
                    onChange={(v) => setVendorField("subscription", "isEmailNotificationEnabled", v)}
                  />
                  <ToggleField
                    label="Push Notifications"
                    checked={form.vendor.subscription.isPushNotificationEnabled}
                    onChange={(v) => setVendorField("subscription", "isPushNotificationEnabled", v)}
                  />
                  <ToggleField
                    label="WhatsApp Notifications"
                    checked={form.vendor.subscription.isWhatsAppNotificationEnabled}
                    onChange={(v) => setVendorField("subscription", "isWhatsAppNotificationEnabled", v)}
                  />
                </Card>
              )}

              {/* ---------------- Customer > Convenience Fee ---------------- */}
              {activeSection === "customer.convenienceFee" && (
                <Card title="Convenience Fee">
                  <ToggleField
                    label="Enabled"
                    checked={form.customer.convenienceFee.isEnabled}
                    onChange={(v) => setCustomerField("convenienceFee", "isEnabled", v)}
                  />
                  <ToggleField
                    label="Charge When No Offer"
                    checked={form.customer.convenienceFee.chargeWhenNoOffer}
                    onChange={(v) => setCustomerField("convenienceFee", "chargeWhenNoOffer", v)}
                  />
                  <div />
                  <NumberField
                    label="Slab Size"
                    value={form.customer.convenienceFee.slabSize}
                    onChange={(v) => setCustomerField("convenienceFee", "slabSize", v)}
                    suffix="₹"
                  />
                  <NumberField
                    label="Fee Per Slab"
                    value={form.customer.convenienceFee.feePerSlab}
                    onChange={(v) => setCustomerField("convenienceFee", "feePerSlab", v)}
                    suffix="₹"
                  />
                  <NumberField
                    label="Max Fee"
                    value={form.customer.convenienceFee.maxFee}
                    onChange={(v) => setCustomerField("convenienceFee", "maxFee", v)}
                    suffix="₹"
                  />
                </Card>
              )}

              {/* ---------------- Customer > Tax ---------------- */}
              {activeSection === "customer.tax" && (
                <Card title="Tax">
                  <ToggleField
                    label="GST Enabled"
                    checked={form.customer.tax.isGstEnabled}
                    onChange={(v) => setCustomerField("tax", "isGstEnabled", v)}
                  />
                  <ToggleField
                    label="GST Inclusive"
                    checked={form.customer.tax.isGstInclusive}
                    onChange={(v) => setCustomerField("tax", "isGstInclusive", v)}
                  />
                  <NumberField
                    label="GST Percentage"
                    value={form.customer.tax.gstPercentage}
                    onChange={(v) => setCustomerField("tax", "gstPercentage", v)}
                    suffix="%"
                  />
                  <TextField
                    label="SAC Code"
                    value={form.customer.tax.sacCode}
                    onChange={(v) => setCustomerField("tax", "sacCode", v)}
                    placeholder="e.g. 998599"
                  />
                </Card>
              )}

              {/* ---------------- Customer > Promo Code ---------------- */}
              {activeSection === "customer.promoCode" && (
                <Card title="Promo Code">
                  <ToggleField
                    label="Enabled"
                    checked={form.customer.promoCode.isEnabled}
                    onChange={(v) => setCustomerField("promoCode", "isEnabled", v)}
                  />
                  <ToggleField
                    label="Allow When No Offer"
                    checked={form.customer.promoCode.allowWhenNoOffer}
                    onChange={(v) => setCustomerField("promoCode", "allowWhenNoOffer", v)}
                  />
                  <ToggleField
                    label="Allow For Guest Preview"
                    checked={form.customer.promoCode.allowForGuestPreview}
                    onChange={(v) => setCustomerField("promoCode", "allowForGuestPreview", v)}
                  />
                </Card>
              )}

              {/* ---------------- Customer > Claim ---------------- */}
              {activeSection === "customer.claim" && (
                <Card title="Claim">
                  <ToggleField
                    label="Enabled"
                    checked={form.customer.claim.isEnabled}
                    onChange={(v) => setCustomerField("claim", "isEnabled", v)}
                  />
                  <ToggleField
                    label="Allow When No Offer"
                    checked={form.customer.claim.allowWhenNoOffer}
                    onChange={(v) => setCustomerField("claim", "allowWhenNoOffer", v)}
                  />
                  <ToggleField
                    label="Allow When Vendor Plan Expired"
                    checked={form.customer.claim.allowWhenVendorPlanExpired}
                    onChange={(v) => setCustomerField("claim", "allowWhenVendorPlanExpired", v)}
                  />
                  <NumberField
                    label="Max Bill Amount"
                    value={form.customer.claim.maxBillAmount}
                    onChange={(v) => setCustomerField("claim", "maxBillAmount", v)}
                    suffix="₹"
                  />
                  <NumberField
                    label="Pending Order Reuse"
                    value={form.customer.claim.pendingOrderReuseMinutes}
                    onChange={(v) => setCustomerField("claim", "pendingOrderReuseMinutes", v)}
                    suffix="minutes"
                  />
                  <NumberField
                    label="Quote TTL"
                    value={form.customer.claim.quoteTtlMinutes}
                    onChange={(v) => setCustomerField("claim", "quoteTtlMinutes", v)}
                    suffix="minutes"
                  />
                  <NumberField
                    label="Vendor Plan Expired Grace"
                    value={form.customer.claim.vendorPlanExpiredGraceDays}
                    onChange={(v) => setCustomerField("claim", "vendorPlanExpiredGraceDays", v)}
                    suffix="days"
                  />
                  <NumberField
                    label="Redemption Window"
                    value={form.customer.claim.redemptionWindowHours}
                    onChange={(v) => setCustomerField("claim", "redemptionWindowHours", v)}
                    suffix="hours"
                  />
                  <ToggleField
                    label="Require Verified Vendor Bank"
                    checked={form.customer.claim.requireVendorVerifiedBank}
                    onChange={(v) => setCustomerField("claim", "requireVendorVerifiedBank", v)}
                  />
                  <p className="text-[10.5px] normal-case text-neutral-500 sm:col-span-3">
                    Require verified vendor bank: when on, a brand whose bank is not verified loses its vouchers from
                    customer listings, and new claims are refused (&quot;not accepting&quot;). Turn it on in production
                    only after the bank report is clean. Default off.
                  </p>
                </Card>
              )}

              {/* ---------------- Customer > Brand Visibility ---------------- */}
              {activeSection === "customer.brandVisibility" && (
                <Card title="Brand Visibility">
                  <ToggleField
                    label="Require Showcase Album"
                    checked={form.customer.brandVisibility.requireShowcase}
                    onChange={(v) => setCustomerField("brandVisibility", "requireShowcase", v)}
                  />
                  <div className="space-y-1.5 text-[10.5px] normal-case text-neutral-500 sm:col-span-3">
                    <p>
                      On: a brand with no customer-visible album — visible, active, and at least{" "}
                      {form.vendor.showcase.minItemsPerSection} photos or videos (Vendor → Showcase → Min Items / Section) —
                      is hidden from customers everywhere, with its vouchers. Brand lists show it as &quot;no visible
                      showcase&quot;.
                    </p>
                    <p>
                      Off: a brand without an album still shows on its profile, in search and by link. A brand with no live
                      voucher and no album stays off the home feed either way.
                    </p>
                    <p>
                      Before turning it on, run the visibility report (node scripts/reportCustomerBrandVisibility.js) to see
                      which brands would disappear. Default off.
                    </p>
                  </div>
                </Card>
              )}

              {/* ---------------- Customer > Notifications ---------------- */}
              {activeSection === "customer.notification" && (
                <Card title="Customer Notifications">
                  <ToggleField
                    label="Email Notifications"
                    checked={form.customer.notification.isEmailNotificationEnabled}
                    onChange={(v) => setCustomerField("notification", "isEmailNotificationEnabled", v)}
                  />
                  <ToggleField
                    label="Push Notifications"
                    checked={form.customer.notification.isPushNotificationEnabled}
                    onChange={(v) => setCustomerField("notification", "isPushNotificationEnabled", v)}
                  />
                  <ToggleField
                    label="WhatsApp Notifications"
                    checked={form.customer.notification.isWhatsAppNotificationEnabled}
                    onChange={(v) => setCustomerField("notification", "isWhatsAppNotificationEnabled", v)}
                  />
                </Card>
              )}

              {/* ---------------- Customer > Invoice ---------------- */}
              {activeSection === "customer.invoice" && (
                <Card title="Invoice">
                  <TextField
                    label="Series Prefix"
                    value={form.customer.invoice.seriesPrefix}
                    onChange={(v) => setCustomerField("invoice", "seriesPrefix", v)}
                    placeholder="e.g. VCH"
                  />
                </Card>
              )}

              {/* ---------------- Customer > Settlement ---------------- */}
              {activeSection === "customer.settlement" && (
                <div className="space-y-4">
                  <Card title="Settlement">
                    <ToggleField
                      label="Enabled"
                      checked={form.customer.settlement.isEnabled}
                      onChange={(v) => setCustomerField("settlement", "isEnabled", v)}
                    />
                    <ToggleField
                      label="Requires Admin Approval"
                      checked={form.customer.settlement.requiresAdminApproval}
                      onChange={(v) => setCustomerField("settlement", "requiresAdminApproval", v)}
                    />
                    <div />
                    <NumberField
                      label="Delay"
                      value={form.customer.settlement.delayDays}
                      onChange={(v) => setCustomerField("settlement", "delayDays", v)}
                      suffix="days"
                    />
                    <NumberField
                      label="Payout Buffer"
                      value={form.customer.settlement.payoutBufferHours}
                      onChange={(v) => setCustomerField("settlement", "payoutBufferHours", v)}
                      suffix="hours"
                    />
                    <NumberField
                      label="Min Payout Amount"
                      value={form.customer.settlement.minPayoutAmount}
                      onChange={(v) => setCustomerField("settlement", "minPayoutAmount", v)}
                      suffix="₹"
                    />
                    <NumberField
                      label="Commission"
                      value={form.customer.settlement.commissionPercent}
                      onChange={(v) => setCustomerField("settlement", "commissionPercent", v)}
                      suffix="%"
                    />
                    <NumberField
                      label="New Vendor Reserve"
                      value={form.customer.settlement.newVendorReserveDays}
                      onChange={(v) => setCustomerField("settlement", "newVendorReserveDays", v)}
                      suffix="days"
                    />
                    <NumberField
                      label="Not-Received Alert"
                      value={form.customer.settlement.notReceivedAlertHours}
                      onChange={(v) => setCustomerField("settlement", "notReceivedAlertHours", v)}
                      suffix="hours"
                    />
                    <SelectField
                      label="Cycle Type"
                      value={form.customer.settlement.cycleType}
                      options={["DAILY", "WEEKLY"]}
                      onChange={(v) => setCustomerField("settlement", "cycleType", v)}
                    />
                    <SelectField
                      label="Payout Provider"
                      value={form.customer.settlement.payoutProvider}
                      options={["MANUAL_BANK", "RAZORPAY_X", "RAZORPAY_ROUTE"]}
                      onChange={(v) => setCustomerField("settlement", "payoutProvider", v)}
                    />
                    <SelectField
                      label="Gateway Fee Bearer"
                      value={form.customer.settlement.gatewayFeeBearer}
                      options={["PLATFORM", "VENDOR", "SHARED"]}
                      onChange={(v) => setCustomerField("settlement", "gatewayFeeBearer", v)}
                    />
                  </Card>

                  <Card
                    title="Reserve"
                    right={
                      <ToggleField
                        label="Enabled"
                        checked={form.customer.settlement.reserve.isEnabled}
                        onChange={(v) => setReserveField("isEnabled", v)}
                      />
                    }
                  >
                    <NumberField
                      label="Reserve Percent"
                      value={form.customer.settlement.reserve.percent}
                      onChange={(v) => setReserveField("percent", v)}
                      suffix="%"
                    />
                    <NumberField
                      label="Hold Days"
                      value={form.customer.settlement.reserve.holdDays}
                      onChange={(v) => setReserveField("holdDays", v)}
                      suffix="days"
                    />
                    <NumberField
                      label="Max Percent"
                      value={form.customer.settlement.reserve.maxPercent}
                      onChange={(v) => setReserveField("maxPercent", v)}
                      suffix="%"
                      disabled
                      hint="Read-only — not accepted by the update API yet."
                    />
                    <NumberField
                      label="Risk Chargeback Count"
                      value={form.customer.settlement.reserve.riskChargebackCount}
                      onChange={(v) => setReserveField("riskChargebackCount", v)}
                    />
                    <NumberField
                      label="Risk Lookback"
                      value={form.customer.settlement.reserve.riskLookbackDays}
                      onChange={(v) => setReserveField("riskLookbackDays", v)}
                      suffix="days"
                      disabled
                      hint="Read-only — not accepted by the update API yet."
                    />
                    <NumberField
                      label="Risk Min Payments"
                      value={form.customer.settlement.reserve.riskMinPayments}
                      onChange={(v) => setReserveField("riskMinPayments", v)}
                      disabled
                      hint="Read-only — not accepted by the update API yet."
                    />
                    <NumberField
                      label="Risk Dispute Rate"
                      value={form.customer.settlement.reserve.riskDisputeRatePercent}
                      onChange={(v) => setReserveField("riskDisputeRatePercent", v)}
                      suffix="%"
                      disabled
                      hint="Read-only — not accepted by the update API yet."
                    />
                    <NumberField
                      label="Risk Percent"
                      value={form.customer.settlement.reserve.riskPercent}
                      onChange={(v) => setReserveField("riskPercent", v)}
                      suffix="%"
                      disabled
                      hint="Read-only — not accepted by the update API yet."
                    />
                  </Card>
                </div>
              )}

              {/* ---------------- Customer > Refund ---------------- */}
              {activeSection === "customer.refund" && (
                <Card title="Refund">
                  <SelectField
                    label="Method"
                    value={form.customer.refund.method}
                    options={["SOURCE", "MANUAL_BANK"]}
                    onChange={(v) => setCustomerField("refund", "method", v)}
                  />
                  <SelectField
                    label="On Vendor Timeout"
                    value={form.customer.refund.onVendorTimeout}
                    options={["ESCALATE", "AUTO_APPROVE"]}
                    onChange={(v) => setCustomerField("refund", "onVendorTimeout", v)}
                  />
                  <div />
                  <ToggleField
                    label="Allow Partial"
                    checked={form.customer.refund.allowPartial}
                    onChange={(v) => setCustomerField("refund", "allowPartial", v)}
                  />
                  <ToggleField
                    label="Release Promo On Refund"
                    checked={form.customer.refund.releasePromoOnRefund}
                    onChange={(v) => setCustomerField("refund", "releasePromoOnRefund", v)}
                  />
                  <div />
                  <NumberField
                    label="Window"
                    value={form.customer.refund.windowHours}
                    onChange={(v) => setCustomerField("refund", "windowHours", v)}
                    suffix="hours"
                  />
                  <NumberField
                    label="Vendor Approval Window"
                    value={form.customer.refund.vendorApprovalHours}
                    onChange={(v) => setCustomerField("refund", "vendorApprovalHours", v)}
                    suffix="hours"
                  />
                  <NumberField
                    label="Admin Buffer"
                    value={form.customer.refund.adminBufferHours}
                    onChange={(v) => setCustomerField("refund", "adminBufferHours", v)}
                    suffix="hours"
                  />
                  <NumberField
                    label="Authorized Alert"
                    value={form.customer.refund.authorizedAlertMinutes}
                    onChange={(v) => setCustomerField("refund", "authorizedAlertMinutes", v)}
                    suffix="minutes"
                  />
                  <NumberField
                    label="Max Open Requests"
                    value={form.customer.refund.maxOpenRequests}
                    onChange={(v) => setCustomerField("refund", "maxOpenRequests", v)}
                  />
                  <NumberField
                    label="Max Rejected / Window"
                    value={form.customer.refund.maxRejectedPerWindow}
                    onChange={(v) => setCustomerField("refund", "maxRejectedPerWindow", v)}
                  />
                  <NumberField
                    label="Request Window"
                    value={form.customer.refund.requestWindowDays}
                    onChange={(v) => setCustomerField("refund", "requestWindowDays", v)}
                    suffix="days"
                  />
                  <NumberField
                    label="Bank Details Stale After"
                    value={form.customer.refund.bankDetailsStaleDays}
                    onChange={(v) => setCustomerField("refund", "bankDetailsStaleDays", v)}
                    suffix="days"
                  />
                  <div className="sm:col-span-3">
                    <NumberListEditor
                      label="Bank Details Reminder Hours"
                      values={form.customer.refund.bankDetailsReminderHours}
                      onChange={(v) => setCustomerField("refund", "bankDetailsReminderHours", v)}
                      placeholder="e.g. 24"
                    />
                  </div>
                </Card>
              )}

              {/* ---------------- Customer > Chargeback ---------------- */}
              {activeSection === "customer.chargeback" && (
                <Card title="Chargeback">
                  <NumberField
                    label="Write-Off After"
                    value={form.customer.chargeback.writeOffDays}
                    onChange={(v) => setCustomerField("chargeback", "writeOffDays", v)}
                    suffix="days"
                  />
                  <div className="sm:col-span-2">
                    <NumberListEditor
                      label="Deadline Alert Hours"
                      values={form.customer.chargeback.deadlineAlertHours}
                      onChange={(v) => setCustomerField("chargeback", "deadlineAlertHours", v)}
                      placeholder="e.g. 72"
                    />
                  </div>
                </Card>
              )}

              {/* ---------------- Customer > Search ---------------- */}
              {activeSection === "customer.search" && (
                <Card title="Search">
                  <ToggleField
                    label="Enabled"
                    checked={form.customer.search.isEnabled}
                    onChange={(v) => setCustomerField("search", "isEnabled", v)}
                  />
                  <NumberField
                    label="Min Query Length"
                    value={form.customer.search.minQueryLength}
                    onChange={(v) => setCustomerField("search", "minQueryLength", v)}
                  />
                  <NumberField
                    label="Section Limit"
                    value={form.customer.search.sectionLimit}
                    onChange={(v) => setCustomerField("search", "sectionLimit", v)}
                  />
                  <NumberField
                    label="History Limit"
                    value={form.customer.search.historyLimit}
                    onChange={(v) => setCustomerField("search", "historyLimit", v)}
                  />
                  <div className="sm:col-span-3">
                    <TagListEditor
                      label="Popular Queries"
                      values={form.customer.search.popularQueries}
                      onChange={(v) => setCustomerField("search", "popularQueries", v)}
                      placeholder="e.g. skincare"
                    />
                  </div>
                </Card>
              )}

              {/* ---------------- Security > OTP ---------------- */}
              {activeSection === "security.otp" && (
                <div className="space-y-4">
                  <Card title="OTP">
                    <NumberField
                      label="Resend Cooldown"
                      value={form.security.otp.resendCooldownSeconds}
                      onChange={(v) => setSecurityField("otp", "resendCooldownSeconds", v)}
                      suffix="seconds"
                      hint="0–3600. 0 = no wait."
                    />
                    <NumberField
                      label="Max Per Hour"
                      value={form.security.otp.maxPerHour}
                      onChange={(v) => setSecurityField("otp", "maxPerHour", v)}
                      hint="1–100, per number / email."
                    />
                    <NumberField
                      label="Max Verify Attempts"
                      value={form.security.otp.maxVerifyAttempts}
                      onChange={(v) => setSecurityField("otp", "maxVerifyAttempts", v)}
                      hint="1–100. Wrong tries per code before it is deleted. Default 5."
                    />
                    <NumberField
                      label="Code Lifetime"
                      value={form.security.otp.ttlSeconds}
                      onChange={(v) => setSecurityField("otp", "ttlSeconds", v)}
                      suffix="seconds"
                      hint="120–1500 (2–25 min). New codes only. Default 300. Update the WhatsApp template text if it states a duration."
                    />
                  </Card>
                  <p className="px-1 text-[11.5px] text-amber-600 dark:text-amber-400">
                    These apply to every customer and vendor — don&apos;t change them for store review. Use the block below.
                  </p>
                  <Card title="Store review (allowlisted numbers)">
                    <NullableNumberField
                      label="Max Verify Attempts"
                      value={form.security.otp.review.maxVerifyAttempts}
                      onChange={(v) => setSecurityField("otp", "review", { ...form.security.otp.review, maxVerifyAttempts: v })}
                      placeholder="Normal value"
                      hint="1–100. Empty = use normal value. Default 100."
                    />
                    <NullableNumberField
                      label="Code Lifetime"
                      value={form.security.otp.review.ttlSeconds}
                      onChange={(v) => setSecurityField("otp", "review", { ...form.security.otp.review, ttlSeconds: v })}
                      suffix="seconds"
                      placeholder="Normal value"
                      hint="120–1500. Empty = use normal value. Default 300."
                    />
                    <NullableNumberField
                      label="Resend Cooldown"
                      value={form.security.otp.review.resendCooldownSeconds}
                      onChange={(v) => setSecurityField("otp", "review", { ...form.security.otp.review, resendCooldownSeconds: v })}
                      suffix="seconds"
                      placeholder="Normal value"
                      hint="0–3600. Empty = use normal value. Default 0."
                    />
                    <NullableNumberField
                      label="Max Per Hour"
                      value={form.security.otp.review.maxPerHour}
                      onChange={(v) => setSecurityField("otp", "review", { ...form.security.otp.review, maxPerHour: v })}
                      placeholder="Normal value"
                      hint="1–100. Empty = use normal value. Default 100."
                    />
                  </Card>
                  <p className="px-1 text-[11px] text-neutral-500">
                    Store review settings apply only to numbers in the server&apos;s OTP_BYPASS_TARGETS, and only to the roles in
                    OTP_BYPASS_ROLES (default customer). Every resend is a paid WhatsApp message.
                  </p>
                </div>
              )}

              {/* ---------------- Security > Signup ---------------- */}
              {activeSection === "security.signup" && (
                <Card title="Signup">
                  <NumberField
                    label="Pending Account Cleanup"
                    value={form.security.signup.pendingAccountDays}
                    onChange={(v) => setSecurityField("signup", "pendingAccountDays", v)}
                    suffix="days"
                    hint="0 = off. Default 7."
                  />
                  <NumberField
                    label="Outlet Number Hold"
                    value={form.security.signup.outletNumberHoldHours}
                    onChange={(v) => setSecurityField("signup", "outletNumberHoldHours", v)}
                    suffix="hours"
                    hint="0 = off. Default 72."
                  />
                  <NumberField
                    label="Hold Reminder"
                    value={form.security.signup.outletHoldReminderHours}
                    onChange={(v) => setSecurityField("signup", "outletHoldReminderHours", v)}
                    suffix="hours"
                    hint="0 = off. Default 24."
                  />
                  <NumberField
                    label="Signup Audit Retention"
                    value={form.security.signup.signupAttemptRetentionDays}
                    onChange={(v) => setSecurityField("signup", "signupAttemptRetentionDays", v)}
                    suffix="days"
                    hint="0 = keep forever. Default 180."
                  />
                  <div className="space-y-1.5 text-[10.5px] normal-case text-neutral-500 sm:col-span-3">
                    <p>0 always switches a setting off — it never means &quot;now&quot;.</p>
                    <p>
                      Pending account cleanup: a self-signup that never entered its OTP is removed this many days after its
                      last code.
                    </p>
                    <p>
                      Outlet number hold: a new outlet whose manager never verifies is cancelled after this many hours and
                      its number is freed. The vendor is reminded this many hours before (Hold Reminder).
                    </p>
                    <p>Signup audit retention: how long signup attempts stay in the signup report.</p>
                  </div>
                </Card>
              )}

              {/* ---------------- Security > Session & Tracking ---------------- */}
              {activeSection === "security.session" && (
                <div className="space-y-4">
                  <Card title="Max Login Age">
                    {SESSION_ROLES.map((role) => (
                      <NumberField
                        key={role}
                        label={SESSION_ROLE_LABEL[role]}
                        value={form.security.session.maxLoginAgeDays[role]}
                        onChange={(v) =>
                          setSecurityField("session", "maxLoginAgeDays", {
                            ...form.security.session.maxLoginAgeDays,
                            [role]: v,
                          })
                        }
                        suffix="days"
                        hint="1–365. Default 30."
                      />
                    ))}
                  </Card>
                  <Card title="Activity">
                    <NumberField
                      label="Idle Logout"
                      value={form.security.session.idleLogoutDays}
                      onChange={(v) => setSecurityField("session", "idleLogoutDays", v)}
                      suffix="days"
                      hint="0 = off. 0–365."
                    />
                    <NumberField
                      label="Active Window"
                      value={form.security.session.activeWindowDays}
                      onChange={(v) => setSecurityField("session", "activeWindowDays", v)}
                      suffix="days"
                      hint="Reports only. 1–365."
                    />
                    <ToggleField
                      label="Platform Tracking"
                      checked={form.security.tracking.isEnabled}
                      onChange={(v) => setSecurityField("tracking", "isEnabled", v)}
                    />
                  </Card>
                  <div className="space-y-1.5 px-1 text-[11px] normal-case">
                    <p className="text-amber-600 dark:text-amber-400">
                      Lowering a max login age, or turning idle logout on, signs people out on their next request — for that
                      role, everyone whose login is older than the new limit. Raising is safe. Don&apos;t lower Customer
                      during a store review.
                    </p>
                    <p className="text-neutral-500">
                      Values above 30 days have no effect today: every login token expires at 30 days anyway.
                    </p>
                    <p className="text-neutral-500">
                      Active window only decides who counts as &quot;active&quot; in the platform report; it never blocks
                      anyone. Platform tracking off stops recording devices and last-seen — requests are never affected,
                      and the session rules above keep working.
                    </p>
                  </div>
                </div>
              )}

              {/* ---------------- Security > Account Deletion ---------------- */}
              {activeSection === "security.accountDeletion" && (
                <Card title="Account Deletion">
                  <NumberField
                    label="Grace Period"
                    value={form.security.accountDeletion.graceDays}
                    onChange={(v) => setSecurityField("accountDeletion", "graceDays", v)}
                    suffix="days"
                    hint="1–1095 (max 3 years). Applies to new requests only. Update the privacy policy text if changed. Default 30."
                  />
                  <ToggleField
                    label="Require OTP for every delete"
                    checked={form.security.accountDeletion.requireOtpForAll}
                    onChange={(v) => setSecurityField("accountDeletion", "requireOtpForAll", v)}
                  />
                  <p className="text-[10.5px] text-neutral-500 sm:col-span-3">
                    When on, old app builds (no OTP) get &quot;Please update the app&quot;. Keep off until old builds are gone.
                  </p>
                </Card>
              )}

              {/* ---------------- Admin > Notifications ---------------- */}
              {activeSection === "admin.notification" && (
                <Card title="Admin Notifications">
                  <ToggleField
                    label="Email Notifications"
                    checked={form.admin.notification.isEmailNotificationEnabled}
                    onChange={(v) => setAdminField("notification", "isEmailNotificationEnabled", v)}
                  />
                  <ToggleField
                    label="Push Notifications"
                    checked={form.admin.notification.isPushNotificationEnabled}
                    onChange={(v) => setAdminField("notification", "isPushNotificationEnabled", v)}
                  />
                  <ToggleField
                    label="WhatsApp Notifications"
                    checked={form.admin.notification.isWhatsAppNotificationEnabled}
                    onChange={(v) => setAdminField("notification", "isWhatsAppNotificationEnabled", v)}
                  />
                  <NumberField
                    label="Max Recipients / Dispatch"
                    value={form.admin.notification.maxRecipientsPerDispatch}
                    onChange={(v) => setAdminField("notification", "maxRecipientsPerDispatch", v)}
                  />
                </Card>
              )}

              {/* ---------------- App > Version & Update ---------------- */}
              {activeSection === "app.version" && (
                <div className="space-y-4">
                  <Card title="Min Version">
                    <TextField
                      label="Android"
                      value={form.app.minVersion.android}
                      onChange={(v) => setAppField("minVersion", "android", v)}
                      placeholder="e.g. 1.0.0"
                    />
                    <TextField
                      label="iOS"
                      value={form.app.minVersion.ios}
                      onChange={(v) => setAppField("minVersion", "ios", v)}
                      placeholder="e.g. 1.0.0"
                    />
                  </Card>
                  <Card title="Latest Version">
                    <TextField
                      label="Android"
                      value={form.app.latestVersion.android}
                      onChange={(v) => setAppField("latestVersion", "android", v)}
                      placeholder="e.g. 1.0.0"
                    />
                    <TextField
                      label="iOS"
                      value={form.app.latestVersion.ios}
                      onChange={(v) => setAppField("latestVersion", "ios", v)}
                      placeholder="e.g. 1.0.0"
                    />
                  </Card>
                  <Card title="Min Build">
                    <NumberField
                      label="Android"
                      value={form.app.minBuild.android}
                      onChange={(v) => setAppField("minBuild", "android", v)}
                      hint="Builds below this must update."
                    />
                    <NumberField
                      label="iOS"
                      value={form.app.minBuild.ios}
                      onChange={(v) => setAppField("minBuild", "ios", v)}
                      hint="On prod, never above the build in App Store review."
                    />
                    <NumberField
                      label="Web"
                      value={form.app.minBuild.web}
                      onChange={(v) => setAppField("minBuild", "web", v)}
                      hint="Web panels below this must reload. 0 = not set."
                    />
                  </Card>
                  <Card title="Latest Build">
                    <NumberField
                      label="Android"
                      value={form.app.latestBuild.android}
                      onChange={(v) => setAppField("latestBuild", "android", v)}
                      hint="Builds below this see an optional update."
                    />
                    <NumberField
                      label="iOS"
                      value={form.app.latestBuild.ios}
                      onChange={(v) => setAppField("latestBuild", "ios", v)}
                      hint="On prod, never above the build in App Store review."
                    />
                    <NumberField
                      label="Web"
                      value={form.app.latestBuild.web}
                      onChange={(v) => setAppField("latestBuild", "web", v)}
                      hint="Newest web build. 0 = not set."
                    />
                  </Card>
                  <p className="px-1 text-[11.5px] text-amber-600 dark:text-amber-400">
                    0 = not set (the version decides). Before store review, keep iOS min / latest build at or below the build under
                    review — otherwise the reviewer sees the update screen.
                  </p>
                  <div className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:bg-neutral-900 dark:shadow-black/20">
                    <p className="mb-4 text-[11.5px] font-semibold uppercase tracking-wide text-neutral-500">
                      Force Update
                    </p>
                    <ToggleField
                      label="Force Update Required"
                      checked={form.app.forceUpdate}
                      onChange={(v) => setAppTopField("forceUpdate", v)}
                    />
                    <p className="mt-1.5 text-[10.5px] text-neutral-500">
                      Forces only users behind the latest version / build. Does nothing unless a latest version or build is set.
                    </p>
                    <div className="mt-4">
                      <TextField
                        label="Update Message"
                        value={form.app.updateMessage}
                        onChange={(v) => setAppTopField("updateMessage", v)}
                        placeholder="Shown to users who must update"
                        textarea
                      />
                      <p className="mt-1 text-[10.5px] text-neutral-500">
                        Max 300 characters. One message for both platforms — don&apos;t name any store.
                      </p>
                    </div>
                  </div>
                  <Card title="Store URLs">
                    <TextField
                      label="Android"
                      value={form.app.storeUrl.android}
                      onChange={(v) => setAppField("storeUrl", "android", v)}
                      placeholder="Play Store link"
                    />
                    <TextField
                      label="iOS"
                      value={form.app.storeUrl.ios}
                      onChange={(v) => setAppField("storeUrl", "ios", v)}
                      placeholder="App Store link"
                    />
                    <p className="text-[10.5px] text-neutral-500 sm:col-span-3">
                      Required — the update button opens these. Must be a full URL.
                    </p>
                  </Card>
                </div>
              )}

              {/* ---------------- App > Support & Features ---------------- */}
              {activeSection === "app.support" && (
                <div className="space-y-4">
                  <Card title="Support">
                    <TextField
                      label="Email"
                      value={form.app.support.email}
                      onChange={(v) => setAppField("support", "email", v)}
                      placeholder="support@trydood.com"
                    />
                    <TextField
                      label="Phone"
                      value={form.app.support.phone}
                      onChange={(v) => setAppField("support", "phone", v)}
                      placeholder="+91 90000 00000"
                    />
                    <TextField
                      label="WhatsApp"
                      value={form.app.support.whatsapp}
                      onChange={(v) => setAppField("support", "whatsapp", v)}
                      placeholder="+91 90000 00000"
                    />
                  </Card>
                  <Card title="Features">
                    <ToggleField
                      label="Promo Codes"
                      checked={form.app.features.promoCodes}
                      onChange={(v) => setAppField("features", "promoCodes", v)}
                    />
                    <ToggleField
                      label="Refunds"
                      checked={form.app.features.refunds}
                      onChange={(v) => setAppField("features", "refunds", v)}
                    />
                    <ToggleField
                      label="Voucher Claims"
                      checked={form.app.features.voucherClaims}
                      onChange={(v) => setAppField("features", "voucherClaims", v)}
                    />
                    <ToggleField
                      label="Search"
                      checked={form.app.features.search}
                      onChange={(v) => setAppField("features", "search", v)}
                    />
                  </Card>
                </div>
              )}

              {/* ---------------- Storage > Provider & Limits ---------------- */}
              {activeSection === "storage.limits" && (
                <div className="space-y-4">
                  <Card title="Storage Provider">
                    <SelectField
                      label="Provider"
                      value={form.storage.provider}
                      options={["CLOUDINARY", "AWS_S3"]}
                      onChange={(v) => setStorageTopField("provider", v)}
                    />
                  </Card>
                  <Card title="Upload Size Ceilings">
                    <NumberField
                      label="Max Image Size"
                      value={form.storage.limits.maxImageSizeMB}
                      onChange={(v) => setStorageField("limits", "maxImageSizeMB", v)}
                      suffix="MB"
                    />
                    <NumberField
                      label="Max GIF Size"
                      value={form.storage.limits.maxGifSizeMB}
                      onChange={(v) => setStorageField("limits", "maxGifSizeMB", v)}
                      suffix="MB"
                    />
                    <NumberField
                      label="Max Video Size"
                      value={form.storage.limits.maxVideoSizeMB}
                      onChange={(v) => setStorageField("limits", "maxVideoSizeMB", v)}
                      suffix="MB"
                    />
                    <NumberField
                      label="Max Document Size"
                      value={form.storage.limits.maxDocumentSizeMB}
                      onChange={(v) => setStorageField("limits", "maxDocumentSizeMB", v)}
                      suffix="MB"
                    />
                    <NumberField
                      label="Max Audio Size"
                      value={form.storage.limits.maxAudioSizeMB}
                      onChange={(v) => setStorageField("limits", "maxAudioSizeMB", v)}
                      suffix="MB"
                      hint="No upload surface uses this yet — held for when one does."
                    />
                  </Card>
                  <p className="text-[11px] text-neutral-500">
                    Image/Video ceilings here are the platform max — Vendor Setting → Showcase can only ask for less, never more.
                  </p>
                </div>
              )}

              {/* ---------------- Storage > Allowed File Types ---------------- */}
              {activeSection === "storage.allowed" && (
                <div className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:bg-neutral-900 dark:shadow-black/20">
                  <p className="mb-4 text-[11.5px] font-semibold uppercase tracking-wide text-neutral-500">
                    Allowed File Types
                  </p>
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <TagListEditor
                      label="Image Types"
                      values={form.storage.allowed.imageTypes}
                      onChange={(v) => setStorageField("allowed", "imageTypes", v)}
                      placeholder="e.g. image/png"
                    />
                    <TagListEditor
                      label="GIF Types"
                      values={form.storage.allowed.gifTypes}
                      onChange={(v) => setStorageField("allowed", "gifTypes", v)}
                      placeholder="e.g. image/gif"
                    />
                    <TagListEditor
                      label="Video Types"
                      values={form.storage.allowed.videoTypes}
                      onChange={(v) => setStorageField("allowed", "videoTypes", v)}
                      placeholder="e.g. video/mp4"
                    />
                    <TagListEditor
                      label="Document Types"
                      values={form.storage.allowed.documentTypes}
                      onChange={(v) => setStorageField("allowed", "documentTypes", v)}
                      placeholder="e.g. application/pdf"
                    />
                    <TagListEditor
                      label="Audio Types"
                      values={form.storage.allowed.audioTypes}
                      onChange={(v) => setStorageField("allowed", "audioTypes", v)}
                      placeholder="e.g. audio/mpeg"
                    />
                  </div>
                </div>
              )}

              {/* ---------------- Storage > Upload & Delivery ---------------- */}
              {activeSection === "storage.upload" && (
                <div className="space-y-4">
                  <Card title="Presigned Upload">
                    <ToggleField
                      label="Presign Enabled"
                      checked={form.storage.upload.presignEnabled}
                      onChange={(v) => setStorageField("upload", "presignEnabled", v)}
                    />
                    <NumberField
                      label="Presign TTL"
                      value={form.storage.upload.presignTtlMinutes}
                      onChange={(v) => setStorageField("upload", "presignTtlMinutes", v)}
                      suffix="minutes"
                      hint="How long a client has to start a presigned upload."
                    />
                    <NumberField
                      label="Upload Intent TTL"
                      value={form.storage.upload.intentTtlMinutes}
                      onChange={(v) => setStorageField("upload", "intentTtlMinutes", v)}
                      suffix="minutes"
                      hint="Must stay ≥ Presign TTL — this is how long an unconfirmed upload survives."
                    />
                  </Card>
                  <Card title="Delivery">
                    <NumberField
                      label="Signed URL TTL"
                      value={form.storage.delivery.signedUrlTtlMinutes}
                      onChange={(v) => setStorageField("delivery", "signedUrlTtlMinutes", v)}
                      suffix="minutes"
                      hint="How long a private document's signed download link stays valid."
                    />
                  </Card>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmActionModal
        open={Boolean(pendingRisk)}
        tone="danger"
        icon={AlertTriangle}
        title={pendingRisk?.title}
        description={<span className="normal-case">{pendingRisk?.description}</span>}
        confirmLabel={pendingRisk?.confirmLabel}
        onClose={() => setPendingRisk(null)}
        onConfirm={() => {
          setPendingRisk(null);
          runSave();
        }}
      />
    </div>
  );
}
