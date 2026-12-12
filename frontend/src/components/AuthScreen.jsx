import { useState } from "react";
import {
  Bot,
  Mail,
  Lock,
  User,
  Store,
  ArrowRight,
  Sparkles,
  Eye,
  EyeOff,
  CheckCheck,
  ShoppingBag,
} from "lucide-react";
import { api } from "../api";

const authThemes = {
  indigo: {
    name: "Indigo",
    dot: "bg-indigo-500",
    pageBg: "from-slate-950 via-indigo-950 to-slate-900",
    panelBg: "from-indigo-600/20 via-violet-600/15 to-fuchsia-600/20",
    glow1: "bg-indigo-500/25",
    glow2: "bg-fuchsia-500/20",
    cursorGlow: "rgba(99, 102, 241, 0.18)",
    logoBg: "from-indigo-500 to-violet-600 shadow-indigo-500/30",
    buttonBg: "from-indigo-500 via-violet-500 to-fuchsia-500 hover:from-indigo-600 hover:to-fuchsia-600 shadow-indigo-500/25",
    ring: "focus:ring-indigo-500/60 focus:border-indigo-400",
    accentText: "text-indigo-400",
    badgeBg: "bg-indigo-500/15 border-indigo-400/30 text-indigo-200",
  },
  rose: {
    name: "Sunset",
    dot: "bg-rose-500",
    pageBg: "from-slate-950 via-rose-950/80 to-slate-900",
    panelBg: "from-rose-500/20 via-orange-500/15 to-amber-500/20",
    glow1: "bg-rose-500/25",
    glow2: "bg-amber-500/20",
    cursorGlow: "rgba(244, 63, 94, 0.18)",
    logoBg: "from-rose-500 to-orange-500 shadow-rose-500/30",
    buttonBg: "from-rose-500 via-pink-500 to-orange-500 hover:from-rose-600 hover:to-orange-600 shadow-rose-500/25",
    ring: "focus:ring-rose-500/60 focus:border-rose-400",
    accentText: "text-rose-400",
    badgeBg: "bg-rose-500/15 border-rose-400/30 text-rose-200",
  },
  ocean: {
    name: "Ocean",
    dot: "bg-sky-500",
    pageBg: "from-slate-950 via-sky-950 to-slate-900",
    panelBg: "from-sky-500/20 via-cyan-500/15 to-blue-600/20",
    glow1: "bg-sky-500/25",
    glow2: "bg-cyan-400/20",
    cursorGlow: "rgba(14, 165, 233, 0.18)",
    logoBg: "from-sky-500 to-blue-600 shadow-sky-500/30",
    buttonBg: "from-sky-500 via-cyan-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 shadow-sky-500/25",
    ring: "focus:ring-sky-500/60 focus:border-sky-400",
    accentText: "text-sky-400",
    badgeBg: "bg-sky-500/15 border-sky-400/30 text-sky-200",
  },
  emerald: {
    name: "Mint",
    dot: "bg-emerald-500",
    pageBg: "from-slate-950 via-emerald-950/80 to-slate-900",
    panelBg: "from-emerald-500/20 via-teal-500/15 to-cyan-500/20",
    glow1: "bg-emerald-500/25",
    glow2: "bg-teal-400/20",
    cursorGlow: "rgba(16, 185, 129, 0.18)",
    logoBg: "from-emerald-500 to-teal-600 shadow-emerald-500/30",
    buttonBg: "from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 shadow-emerald-500/25",
    ring: "focus:ring-emerald-500/60 focus:border-emerald-400",
    accentText: "text-emerald-400",
    badgeBg: "bg-emerald-500/15 border-emerald-400/30 text-emerald-200",
  },
};

export default function AuthScreen({ onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [themeKey, setThemeKey] = useState("indigo");
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });
  const [showPassword, setShowPassword] = useState(false);

  const [ownerName, setOwnerName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("Retail & Services");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const theme = authThemes[themeKey];

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMousePos({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data =
        mode === "signup"
          ? await api.signup({
              ownerName,
              businessName,
              category,
              email,
              password,
            })
          : await api.login({ email, password });

      onAuthSuccess(data);
    } catch (err) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className={`relative min-h-screen flex items-center justify-center bg-gradient-to-br ${theme.pageBg} px-4 py-8 overflow-hidden transition-colors duration-700`}
    >
      {/* Interactive Mouse Glow + Ambient Orbs */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(650px circle at ${mousePos.x}% ${mousePos.y}%, ${theme.cursorGlow}, transparent 60%)`,
        }}
      />
      <div
        className={`pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full blur-3xl transition-colors duration-700 ${theme.glow1}`}
      />
      <div
        className={`pointer-events-none absolute -bottom-28 -right-24 w-96 h-96 rounded-full blur-3xl transition-colors duration-700 ${theme.glow2}`}
      />

      {/* Theme Switcher Pill (Top Right) */}
      <div className="absolute top-5 right-5 z-20 flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/15 px-3.5 py-2 rounded-full">
        <span className="text-[11px] font-medium text-slate-300">Theme</span>
        {Object.entries(authThemes).map(([key, t]) => (
          <button
            key={key}
            type="button"
            onClick={() => setThemeKey(key)}
            title={t.name}
            className={`w-4 h-4 rounded-full ${t.dot} transition-transform ${
              themeKey === key
                ? "scale-125 ring-2 ring-white ring-offset-2 ring-offset-slate-900"
                : "opacity-60 hover:opacity-100"
            }`}
          />
        ))}
      </div>

      {/* Main Split Glass Container */}
      <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-3xl overflow-hidden bg-white/[0.06] backdrop-blur-2xl border border-white/15 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.6)]">
        {/* Left Visual Showcase Panel (Desktop) */}
        <div
          className={`hidden md:flex md:col-span-5 flex-col justify-between p-8 bg-gradient-to-br ${theme.panelBg} border-r border-white/10 text-white`}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${theme.logoBg} shadow-lg flex items-center justify-center`}
              >
                <Bot className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">Talkora</h1>
                <p className="text-[11px] text-slate-300">AI Business Assistant</p>
              </div>
            </div>

            <div className="pt-4 space-y-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-3 py-1 rounded-full border ${theme.badgeBg}`}
              >
                <Sparkles className="w-3 h-3" /> Powered by Gemini AI
              </span>
              <h2 className="text-2xl font-bold leading-snug">
                Turn WhatsApp chats into instant orders & bookings.
              </h2>
              <p className="text-xs text-slate-300/90 leading-relaxed">
                Manage your catalog, automate customer replies 24/7, and track every order from one clean dashboard.
              </p>
            </div>
          </div>

          {/* Mini Live Chat Preview Card */}
          <div className="mt-6 bg-slate-950/55 backdrop-blur-md border border-white/10 rounded-2xl p-4 space-y-2.5 text-xs">
            <div className="flex justify-end">
              <div className="bg-white/15 text-white px-3 py-2 rounded-2xl rounded-tr-none max-w-[85%]">
                Order 1 Chocolate Cake for 6 PM
                <div className="flex items-center justify-end gap-1 text-[9px] text-slate-300 mt-0.5">
                  <span>4:12 PM</span>
                  <CheckCheck className="w-3 h-3 text-sky-400" />
                </div>
              </div>
            </div>
            <div className="flex justify-start">
              <div className="bg-white/10 border border-white/10 text-slate-100 px-3 py-2 rounded-2xl rounded-tl-none space-y-1.5">
                <p>Done! Your order is confirmed for 6 PM.</p>
                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/25 px-2 py-1 rounded-lg">
                  <ShoppingBag className="w-3 h-3 shrink-0" />
                  Auto-saved to Orders • ₹500
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 bg-slate-900/75 p-7 md:p-10 text-white">
          {/* Mobile Brand Header */}
          <div className="flex md:hidden items-center gap-3 mb-6">
            <div
              className={`w-10 h-10 rounded-xl bg-gradient-to-br ${theme.logoBg} shadow-lg flex items-center justify-center`}
            >
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">Talkora</h1>
              <p className="text-[11px] text-slate-400">AI WhatsApp Assistant</p>
            </div>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-bold tracking-tight">
              {mode === "login" ? "Welcome back" : "Create your workspace"}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {mode === "login"
                ? "Sign in to manage your WhatsApp bot, orders, and catalog."
                : "Set up your AI business assistant in less than 30 seconds."}
            </p>
          </div>

          {/* Mode Switcher */}
          <div className="grid grid-cols-2 bg-white/5 border border-white/10 p-1 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition ${
                mode === "login"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError("");
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition ${
                mode === "signup"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "signup" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Your Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Your name"
                      className={`w-full pl-10 pr-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring} transition`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Business Name
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g., Sweet Crust"
                      className={`w-full pl-10 pr-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring} transition`}
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Business Category
                  </label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g., Bakery, Salon, Boutique, Clinic"
                    className={`w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring} transition`}
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@business.com"
                  className={`w-full pl-10 pr-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring} transition`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`w-full pl-10 pr-11 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring} transition`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full mt-3 py-3 bg-gradient-to-r ${theme.buttonBg} disabled:opacity-60 text-white font-semibold text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all duration-300`}
            >
              {loading
                ? "Please wait..."
                : mode === "signup"
                ? "Launch My Business Dashboard"
                : "Sign In to Dashboard"}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}