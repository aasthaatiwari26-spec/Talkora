import { useState, useEffect } from "react";
import {
  MessageCircle,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Unplug,
  Loader2,
  Copy,
  Check,
} from "lucide-react";
import { api } from "../api";

export default function WhatsAppCard({ onStatusChange }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState("");
  const [copiedPath, setCopiedPath] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await api.getWhatsappStatus();
        if (active) {
          setStatus(data);
          onStatusChange?.(data);
        }
      } catch {
        if (active) setStatus({ connected: false });
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleConnect = async (e) => {
    e.preventDefault();
    setError("");
    if (!phoneNumberId.trim() || !accessToken.trim()) {
      setError("Please enter both Phone Number ID and Access Token.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await api.connectWhatsapp(
        phoneNumberId.trim(),
        accessToken.trim()
      );
      setStatus(data);
      onStatusChange?.(data);
      setPhoneNumberId("");
      setAccessToken("");
    } catch (err) {
      setError(err.message || "Could not connect WhatsApp.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm("Disconnect your WhatsApp Business number?")) return;
    setDisconnecting(true);
    setError("");
    try {
      const data = await api.disconnectWhatsapp();
      setStatus(data);
      onStatusChange?.(data);
    } catch (err) {
      setError(err.message || "Could not disconnect.");
    } finally {
      setDisconnecting(false);
    }
  };

  const copyWebhookPath = () => {
    navigator.clipboard?.writeText("/api/webhook/whatsapp");
    setCopiedPath(true);
    setTimeout(() => setCopiedPath(false), 2000);
  };

  const connected = Boolean(status?.connected);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-emerald-600" />
          <h4 className="font-semibold text-sm text-slate-800">
            WhatsApp Cloud API
          </h4>
        </div>
        {loading ? (
          <span className="text-[11px] text-slate-400">Checking...</span>
        ) : connected ? (
          <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Connected
          </span>
        ) : (
          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
            Not connected
          </span>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {!loading && connected ? (
        <div className="space-y-3">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 text-xs space-y-1">
            {status.verifiedName && (
              <p className="font-semibold text-slate-800 text-sm">
                {status.verifiedName}
              </p>
            )}
            <p className="text-slate-700">
              Number:{" "}
              <span className="font-mono font-medium">
                {status.displayNumber || "Verified"}
              </span>
            </p>
            <p className="text-slate-500">
              Phone ID:{" "}
              <span className="font-mono">{status.phoneNumberId}</span>
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-600 space-y-1">
            <p className="font-semibold text-slate-700">Webhook endpoint path</p>
            <div className="flex items-center justify-between gap-2">
              <code className="font-mono text-slate-700 truncate">
                /api/webhook/whatsapp
              </code>
              <button
                type="button"
                onClick={copyWebhookPath}
                className="text-emerald-700 hover:text-emerald-800 font-medium flex items-center gap-1 shrink-0"
              >
                {copiedPath ? (
                  <>
                    <Check className="w-3 h-3" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <p className="text-slate-400">
              Add your ngrok/Render base URL before this path in Meta Developer Portal.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDisconnect}
            disabled={disconnecting}
            className="w-full py-2 px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
          >
            <Unplug className="w-3.5 h-3.5" />
            {disconnecting ? "Disconnecting..." : "Disconnect WhatsApp"}
          </button>
        </div>
      ) : !loading ? (
        <form onSubmit={handleConnect} className="space-y-3">
          <p className="text-xs text-slate-500">
            Paste your <strong>Phone Number ID</strong> and{" "}
            <strong>Access Token</strong> from Meta Developer Portal (WhatsApp → API Setup).
          </p>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Phone Number ID
            </label>
            <input
              type="text"
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="e.g. 123456789012345"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Access Token
            </label>
            <div className="relative">
              <input
                type={showToken ? "text" : "password"}
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder="EAA..."
                className="w-full pl-3 pr-9 py-2 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                title={showToken ? "Hide token" : "Show token"}
              >
                {showToken ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Verifying with Meta...
              </>
            ) : (
              "Connect WhatsApp"
            )}
          </button>
        </form>
      ) : null}
    </div>
  );
}