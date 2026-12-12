import { useState, useEffect } from "react";
import {
  Store,
  Save,
  Check,
  RotateCcw,
  Clock,
  MapPin,
  Bot,
  Sparkles,
  Moon,
  QrCode,
  Link as LinkIcon,
} from "lucide-react";
import { api } from "../api";
import WhatsAppCard from "./WhatsAppCard";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const DEFAULT_AFTER_HOURS_MSG =
  "Hi! We're currently closed. We'll be back during our working hours. Please leave a message and we'll get back to you soon!";

const presets = [
  {
    name: "Sweet Crumbs Bakery",
    category: "Bakery & Cafe",
    timings: "9:00 AM - 9:00 PM (Daily)",
    location: "Kothrud, Pune",
    welcomeMessage:
      "Hello! Welcome to Sweet Crumbs Bakery. Ask about our cakes, prices, or place an order!",
    openTime: "09:00",
    closeTime: "21:00",
    closedDays: [],
  },
  {
    name: "Urban Glow Salon",
    category: "Salon & Spa",
    timings: "10:00 AM - 8:30 PM (Tue-Sun)",
    location: "Baner, Pune",
    welcomeMessage:
      "Hi! Welcome to Urban Glow Salon. Check our services or book an appointment anytime!",
    openTime: "10:00",
    closeTime: "20:30",
    closedDays: ["Mon"],
  },
  {
    name: "CarePlus Dental Clinic",
    category: "Healthcare & Clinic",
    timings: "10:00 AM - 7:00 PM (Mon-Sat)",
    location: "Viman Nagar, Pune",
    welcomeMessage:
      "Hello! Welcome to CarePlus Dental Clinic. Let us know if you'd like to book a consultation.",
    openTime: "10:00",
    closeTime: "19:00",
    closedDays: ["Sun"],
  },
];

const TEXT_FIELDS = [
  "name",
  "category",
  "timings",
  "location",
  "welcomeMessage",
  "openTime",
  "closeTime",
  "afterHoursMessage",
  "upiId",
  "paymentLink",
];

const inputClass =
  "w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";

function normalizeBusiness(b) {
  return {
    ...b,
    afterHoursEnabled: Boolean(b?.afterHoursEnabled),
    openTime: b?.openTime || "10:00",
    closeTime: b?.closeTime || "20:00",
    closedDays: b?.closedDays || [],
    afterHoursMessage: b?.afterHoursMessage || DEFAULT_AFTER_HOURS_MSG,
    upiId: b?.upiId || "",
    paymentLink: b?.paymentLink || "",
  };
}

function isClosedNow(b) {
  if (!b.afterHoursEnabled) return false;
  const now = new Date();
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const today = dayNames[now.getDay()];
  if ((b.closedDays || []).includes(today)) return true;

  const pad = (n) => String(n).padStart(2, "0");
  const nowStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const openStr = b.openTime || "10:00";
  const closeStr = b.closeTime || "20:00";

  if (openStr <= closeStr) {
    return !(nowStr >= openStr && nowStr <= closeStr);
  }
  return nowStr > closeStr && nowStr < openStr;
}

export default function BusinessSettings({
  business,
  setBusiness,
  onWhatsappChange,
}) {
  const normalizedBiz = normalizeBusiness(business);
  const [draft, setDraft] = useState(normalizedBiz);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(normalizeBusiness(business));
  }, [business]);

  const isDirty =
    TEXT_FIELDS.some((f) => (draft[f] ?? "") !== (normalizedBiz[f] ?? "")) ||
    draft.afterHoursEnabled !== normalizedBiz.afterHoursEnabled ||
    JSON.stringify([...(draft.closedDays || [])].sort()) !==
      JSON.stringify([...(normalizedBiz.closedDays || [])].sort());

  const currentlyClosed = isClosedNow(draft);

  const previewUpiUri = draft.upiId?.trim()
    ? `upi://pay?pa=${encodeURIComponent(draft.upiId.trim())}&pn=${encodeURIComponent(
        draft.name || "Business"
      )}&cu=INR`
    : "";

  const handleChange = (e) => {
    setSaved(false);
    setDraft({ ...draft, [e.target.name]: e.target.value });
  };

  const toggleAfterHours = () => {
    setSaved(false);
    setDraft({ ...draft, afterHoursEnabled: !draft.afterHoursEnabled });
  };

  const toggleClosedDay = (day) => {
    setSaved(false);
    const current = draft.closedDays || [];
    const next = current.includes(day)
      ? current.filter((d) => d !== day)
      : [...current, day];
    setDraft({ ...draft, closedDays: next });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      const updated = await api.updateBusiness(draft);
      setBusiness(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      alert("Save failed: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePreset = (preset) => {
    setSaved(false);
    setDraft({ ...draft, ...preset });
  };

  const handleReset = () => {
    setSaved(false);
    setDraft(normalizedBiz);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
      {/* ---------- Left: form ---------- */}
      <div className="lg:col-span-3 space-y-6">
        {/* Quick Presets */}
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <p className="text-sm font-semibold text-slate-700">
              Start from a sample profile
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => handlePreset(preset)}
                className="text-xs px-3 py-2 rounded-lg border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700 transition font-medium"
              >
                {preset.name}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 mt-2">
            This only fills the form below. Nothing changes until you click Save.
          </p>
        </div>

        {/* Main Form */}
        <form onSubmit={handleSave} className="space-y-6">
          {/* Business Profile Card */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Store className="w-5 h-5 text-emerald-600" />
                <h3 className="font-semibold text-slate-800">Business Profile</h3>
              </div>
              {isDirty && (
                <span className="text-[11px] font-semibold text-amber-700 bg-amber-100 px-2.5 py-1 rounded-full">
                  Unsaved changes
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Business Name
              </label>
              <input
                type="text"
                name="name"
                value={draft.name ?? ""}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Business Category
                </label>
                <input
                  type="text"
                  name="category"
                  value={draft.category ?? ""}
                  onChange={handleChange}
                  placeholder="e.g. Retail, Salon, Clinic, Bakery"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Working Hours (Display Text)
                </label>
                <input
                  type="text"
                  name="timings"
                  value={draft.timings ?? ""}
                  onChange={handleChange}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Location / Address
              </label>
              <input
                type="text"
                name="location"
                value={draft.location ?? ""}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                WhatsApp Welcome Message
              </label>
              <textarea
                name="welcomeMessage"
                rows={3}
                maxLength={300}
                value={draft.welcomeMessage ?? ""}
                onChange={handleChange}
                className={inputClass}
              />
              <p className="text-[11px] text-slate-400 text-right mt-0.5">
                {(draft.welcomeMessage ?? "").length}/300
              </p>
            </div>
          </div>

          {/* Business Hours Auto-Reply Card */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Moon className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="font-semibold text-slate-800">
                    Business Hours Auto-Reply
                  </h3>
                  <p className="text-xs text-slate-500">
                    Automatically reply to customers when your business is closed.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleAfterHours}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                  draft.afterHoursEnabled ? "bg-emerald-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    draft.afterHoursEnabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {draft.afterHoursEnabled && (
              <div className="space-y-4">
                <div className="flex items-center justify-between bg-slate-50 px-3.5 py-2.5 rounded-lg border border-slate-200">
                  <span className="text-xs font-medium text-slate-600">
                    Current Shop Status
                  </span>
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      currentlyClosed
                        ? "bg-amber-100 text-amber-700"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {currentlyClosed
                      ? "Closed now • Auto-reply active"
                      : "Open now • Normal AI active"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Opening Time
                    </label>
                    <input
                      type="time"
                      name="openTime"
                      value={draft.openTime}
                      onChange={handleChange}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Closing Time
                    </label>
                    <input
                      type="time"
                      name="closeTime"
                      value={draft.closeTime}
                      onChange={handleChange}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1.5">
                    Weekly Off Days (Optional)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {DAYS.map((day) => {
                      const isOff = (draft.closedDays || []).includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleClosedDay(day)}
                          className={`text-xs px-3 py-1.5 rounded-lg border font-medium transition ${
                            isOff
                              ? "bg-rose-50 border-rose-300 text-rose-700"
                              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    After-Hours Auto-Reply Message
                  </label>
                  <textarea
                    name="afterHoursMessage"
                    rows={3}
                    maxLength={300}
                    value={draft.afterHoursMessage ?? ""}
                    onChange={handleChange}
                    className={inputClass}
                  />
                  <p className="text-[11px] text-slate-400 text-right mt-0.5">
                    {(draft.afterHoursMessage ?? "").length}/300
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Payments & UPI QR Card */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <QrCode className="w-5 h-5 text-emerald-600" />
              <div>
                <h3 className="font-semibold text-slate-800">
                  Payments & UPI QR
                </h3>
                <p className="text-xs text-slate-500">
                  Automatically send a scannable UPI QR or payment link when an order is confirmed.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  UPI ID (GPay / PhonePe / Paytm)
                </label>
                <input
                  type="text"
                  name="upiId"
                  value={draft.upiId ?? ""}
                  onChange={handleChange}
                  placeholder="e.g. yourshop@okaxis"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Payment Link (Optional — Razorpay / Stripe)
                </label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    name="paymentLink"
                    value={draft.paymentLink ?? ""}
                    onChange={handleChange}
                    placeholder="https://rzp.io/l/yourshop"
                    className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>

            {previewUpiUri && (
              <div className="flex items-center gap-4 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(
                    previewUpiUri
                  )}`}
                  alt="UPI QR Preview"
                  className="w-24 h-24 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-700">
                    Live UPI QR Preview
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    UPI ID: <span className="font-mono text-slate-700">{draft.upiId}</span>
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    When a customer places an order, the QR code will automatically include the exact order amount.
                  </p>
                </div>
              </div>
            )}

            {/* Save / Discard Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={saving || !isDirty}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium flex items-center gap-2 transition"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save Changes"}
              </button>

              {isDirty && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg flex items-center gap-1.5 transition"
                >
                  <RotateCcw className="w-4 h-4" /> Discard
                </button>
              )}

              {saved && (
                <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                  <Check className="w-4 h-4" /> Saved!
                </span>
              )}
            </div>
          </div>
        </form>
      </div>

      {/* ---------- Right: live preview + WhatsApp Cloud API ---------- */}
      <div className="lg:col-span-2 space-y-6 lg:sticky lg:top-0">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide px-5 pt-4">
            Live preview
          </p>
          <div className="m-4 rounded-2xl overflow-hidden border border-slate-200">
            <div className="bg-emerald-700 text-white px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate">
                  {draft.name || "Your Business"}
                </p>
                <p className="text-[11px] text-emerald-100 truncate">
                  {currentlyClosed
                    ? "Closed • Auto-reply on"
                    : `Online • ${draft.category || "Category"}`}
                </p>
              </div>
            </div>
            <div className="bg-[#efeae2] p-4 min-h-[110px] space-y-2.5">
              <div className="max-w-[90%] bg-white rounded-2xl rounded-tl-none shadow-sm px-3.5 py-2.5 text-sm text-slate-800 whitespace-pre-line">
                {draft.welcomeMessage || "Your welcome message will appear here."}
                <p className="text-[10px] text-slate-400 text-right mt-1">now</p>
              </div>

              {draft.afterHoursEnabled && (
                <div className="max-w-[90%] bg-amber-50 border border-amber-200 rounded-2xl rounded-tl-none shadow-sm px-3.5 py-2.5 text-sm text-slate-800 whitespace-pre-line">
                  <p className="text-[10px] font-semibold text-amber-700 mb-1 flex items-center gap-1">
                    <Moon className="w-3 h-3" /> After-hours reply
                  </p>
                  {draft.afterHoursMessage || DEFAULT_AFTER_HOURS_MSG}
                  <p className="text-[10px] text-slate-400 text-right mt-1">
                    when closed
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="px-5 pb-5 space-y-2 text-xs text-slate-600">
            <p className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {draft.timings || "Working hours not set"}
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              {draft.location || "Location not set"}
            </p>
            {draft.upiId && (
              <p className="flex items-center gap-2 text-emerald-700 font-medium">
                <QrCode className="w-3.5 h-3.5" />
                UPI: {draft.upiId}
              </p>
            )}
          </div>
        </div>

        <WhatsAppCard onStatusChange={onWhatsappChange} />
      </div>
    </div>
  );
}