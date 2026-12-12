import { useState, useEffect } from "react";
import { api, getToken, setToken, clearToken } from "./api";
import AuthScreen from "./components/AuthScreen";
import ChatSimulator from "./components/ChatSimulator";
import BusinessSettings from "./components/BusinessSettings";
import CatalogManager from "./components/CatalogManager";
import OrdersManager from "./components/OrdersManager";
import BookingsManager from "./components/BookingsManager";
import InboxPage from "./components/Inbox";
import AnalyticsPanel from "./components/AnalyticsPanel";
import CustomersPage from "./components/CustomersPage";
import {
  LayoutDashboard,
  MessageSquare,
  ShoppingBag,
  Calendar,
  Package,
  Settings,
  Bot,
  Inbox as InboxIcon,
  IndianRupee,
  LogOut,
  Check,
  AlertCircle,
  Power,
  ChevronRight,
  Users,
} from "lucide-react";

const navItems = [
  { id: "overview", label: "Overview", shortLabel: "Home", icon: LayoutDashboard },
  { id: "inbox", label: "Inbox", shortLabel: "Inbox", icon: InboxIcon },
  { id: "chat", label: "Chat Simulator", shortLabel: "Chat", icon: MessageSquare },
  { id: "orders", label: "Orders", shortLabel: "Orders", icon: ShoppingBag },
  { id: "bookings", label: "Bookings", shortLabel: "Bookings", icon: Calendar },
  { id: "customers", label: "Customers", shortLabel: "Clients", icon: Users },
  { id: "catalog", label: "Catalog & FAQs", shortLabel: "Catalog", icon: Package },
  { id: "settings", label: "Business Settings", shortLabel: "Settings", icon: Settings },
];

const themes = {
  emerald: {
    name: "Mint",
    dot: "bg-emerald-500",
    bgGlow1: "bg-emerald-300/30",
    bgGlow2: "bg-teal-300/25",
    cursorGlow: "rgba(16, 185, 129, 0.14)",
    orbGradient: "from-emerald-500 to-teal-600",
    ring: "border-emerald-400/40",
    accentText: "text-emerald-600",
    pillBg: "hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200",
  },
  violet: {
    name: "Lavender",
    dot: "bg-violet-500",
    bgGlow1: "bg-violet-300/30",
    bgGlow2: "bg-fuchsia-300/25",
    cursorGlow: "rgba(139, 92, 246, 0.14)",
    orbGradient: "from-violet-500 to-indigo-600",
    ring: "border-violet-400/40",
    accentText: "text-violet-600",
    pillBg: "hover:bg-violet-50 hover:text-violet-700 hover:border-violet-200",
  },
  rose: {
    name: "Peach",
    dot: "bg-rose-400",
    bgGlow1: "bg-rose-300/30",
    bgGlow2: "bg-amber-200/30",
    cursorGlow: "rgba(244, 63, 94, 0.12)",
    orbGradient: "from-rose-500 to-orange-400",
    ring: "border-rose-400/40",
    accentText: "text-rose-500",
    pillBg: "hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200",
  },
};

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  const [themeKey, setThemeKey] = useState("emerald");
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });
  const [togglingBot, setTogglingBot] = useState(false);
  const [whatsappConnected, setWhatsappConnected] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const [business, setBusiness] = useState({
    name: "My Small Business",
    category: "Retail & Services",
    timings: "10:00 AM - 8:00 PM (Daily)",
    location: "Pune, India",
    welcomeMessage:
      "Hello! Welcome to My Small Business. How can I help you today?",
    botEnabled: true,
  });

  const [catalog, setCatalog] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [orders, setOrders] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [backendOnline, setBackendOnline] = useState(false);

  const theme = themes[themeKey];
  const botOn = business.botEnabled !== false;

  // Check existing login session on page load
  useEffect(() => {
    async function checkAuth() {
      if (!getToken()) {
        setAuthChecking(false);
        return;
      }
      try {
        const me = await api.getMe();
        setUser(me);
      } catch {
        clearToken();
        setUser(null);
      } finally {
        setAuthChecking(false);
      }
    }
    checkAuth();
  }, []);

  // Load this owner's business data once logged in
  useEffect(() => {
    if (!user) return;
    async function loadAllData() {
      try {
        const [bizData, catData, faqData, ordData, bkgData, waData] =
          await Promise.all([
            api.getBusiness(),
            api.getCatalog(),
            api.getFaqs(),
            api.getOrders(),
            api.getBookings(),
            api.getWhatsappStatus().catch(() => ({ connected: false })),
          ]);
        setBusiness(bizData);
        setCatalog(catData);
        setFaqs(faqData);
        setOrders(ordData);
        setBookings(bkgData);
        setWhatsappConnected(Boolean(waData?.connected));
        setBackendOnline(true);
      } catch (err) {
        console.error("Failed to load data from backend:", err);
        setBackendOnline(false);
      }
    }
    loadAllData();
  }, [user]);

  const handleToggleBot = async () => {
    if (togglingBot) return;
    const next = !botOn;
    setTogglingBot(true);
    setBusiness((prev) => ({ ...prev, botEnabled: next }));
    try {
      await api.toggleGlobalBot(next);
    } catch (err) {
      setBusiness((prev) => ({ ...prev, botEnabled: !next }));
      alert("Could not update bot status: " + err.message);
    } finally {
      setTogglingBot(false);
    }
  };

  const handleAuthSuccess = (data) => {
    setToken(data.token);
    setUser(data.user);
    setActiveTab("overview");
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore error on logout
    }
    clearToken();
    try {
      localStorage.removeItem("talkora_chat_v1");
    } catch {
      // ignore
    }
    setUser(null);
    setCatalog([]);
    setFaqs([]);
    setOrders([]);
    setBookings([]);
    setWhatsappConnected(false);
  };

  if (authChecking) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
        Loading Talkora...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthSuccess={handleAuthSuccess} />;
  }

  // ---------- Overview calculations ----------
  const totalRevenue = orders
    .filter((o) => o.status !== "Cancelled")
    .reduce((sum, o) => sum + o.amount, 0);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const closedStatuses = ["Delivered", "Completed", "Cancelled"];
  const pendingOrders = orders.filter((o) => !closedStatuses.includes(o.status));

  const setupSteps = [
    { label: "Add your products", done: catalog.length > 0, tab: "catalog" },
    { label: "Add FAQs", done: faqs.length > 0, tab: "catalog" },
    {
      label: "Test the bot in Chat Simulator",
      done: orders.length > 0 || bookings.length > 0,
      tab: "chat",
    },
    {
      label: "Connect your WhatsApp number",
      done: whatsappConnected,
      tab: "settings",
    },
  ];
  const setupDone = setupSteps.filter((s) => s.done).length;

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMousePos({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };

  return (
    <div className="flex h-screen bg-slate-50 text-slate-800">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 bg-slate-900 text-white flex-col z-20">
        <div className="p-6 flex items-center gap-3 border-b border-slate-800">
          <div
            className={`p-2 bg-gradient-to-br ${theme.orbGradient} rounded-lg transition-all duration-500`}
          >
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Talkora</h1>
            <p className="text-xs text-slate-400">WhatsApp Assistant</p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? "bg-white/10 text-white border border-white/10"
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="w-5 h-5" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="text-xs text-slate-400">
            Status:{" "}
            {backendOnline ? (
              <span className="text-emerald-400 font-semibold">
                ● API & DB Connected
              </span>
            ) : (
              <span className="text-rose-400 font-semibold">● Backend Offline</span>
            )}
          </div>
          <button
            onClick={() => setShowLogoutConfirm(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 transition"
          >
            <LogOut className="w-4 h-4" />
            Logout ({user.ownerName})
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div
        onMouseMove={handleMouseMove}
        className="relative flex-1 flex flex-col overflow-hidden bg-slate-50"
      >
        {/* Interactive Background Colour Touch */}
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            background: `radial-gradient(600px circle at ${mousePos.x}% ${mousePos.y}%, ${theme.cursorGlow}, transparent 65%)`,
          }}
        />
        <div
          className={`pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full blur-3xl transition-colors duration-700 ${theme.bgGlow1}`}
        />
        <div
          className={`pointer-events-none absolute top-1/3 -left-24 w-72 h-72 rounded-full blur-3xl transition-colors duration-700 ${theme.bgGlow2}`}
        />

        {/* Top Navbar */}
        <header className="relative z-10 h-16 bg-white/75 backdrop-blur-md border-b border-slate-200/70 px-4 md:px-8 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className={`md:hidden p-1.5 bg-gradient-to-br ${theme.orbGradient} rounded-lg`}
            >
              <Bot className="w-5 h-5 text-white" />
            </div>
            <h2 className="text-base md:text-lg font-semibold">
              {navItems.find((item) => item.id === activeTab)?.label}
            </h2>
          </div>

          <div className="flex items-center gap-3 text-xs md:text-sm text-slate-500">
            <span
              className={`md:hidden w-2.5 h-2.5 rounded-full ${
                backendOnline ? "bg-emerald-500" : "bg-rose-500"
              }`}
            />
            <span className="font-medium text-slate-700 truncate max-w-[130px] md:max-w-none">
              {business.name}
            </span>
            <span className="hidden md:inline">• {user.ownerName}</span>
            <button
              onClick={() => setShowLogoutConfirm(true)}
              title="Logout"
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="relative z-10 flex-1 p-4 md:p-8 pb-24 md:pb-8 overflow-y-auto flex flex-col">
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Greeting + Bot ON/OFF */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-xl md:text-2xl font-bold text-slate-800">
                    {greeting}, {user.ownerName} 👋
                  </h3>
                  <p className="text-sm text-slate-500 mt-0.5">
                    {pendingOrders.length > 0
                      ? `${pendingOrders.length} order${
                          pendingOrders.length > 1 ? "s" : ""
                        } need your attention today.`
                      : "You're all caught up. Your assistant is handling things."}
                  </p>
                </div>
                <button
                  onClick={handleToggleBot}
                  disabled={togglingBot}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold border transition disabled:opacity-60 ${
                    botOn
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                      : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
                  }`}
                >
                  <Power className="w-4 h-4" />
                  Bot {botOn ? "ON" : "OFF"}
                </button>
              </div>

              {/* Stat cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                {[
                  { label: "Total Orders", value: orders.length, icon: ShoppingBag },
                  {
                    label: "Revenue",
                    value: `₹${totalRevenue}`,
                    icon: IndianRupee,
                    accent: true,
                  },
                  { label: "Bookings", value: bookings.length, icon: Calendar },
                  {
                    label: "Catalog / FAQs",
                    value: `${catalog.length} / ${faqs.length}`,
                    icon: Package,
                  },
                ].map((s) => {
                  const Icon = s.icon;
                  return (
                    <div
                      key={s.label}
                      className="bg-white/80 backdrop-blur-md p-4 rounded-2xl border border-white shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500">{s.label}</p>
                        <Icon
                          className={`w-4 h-4 ${
                            s.accent ? theme.accentText : "text-slate-400"
                          }`}
                        />
                      </div>
                      <p
                        className={`text-xl md:text-2xl font-bold mt-1 ${
                          s.accent ? theme.accentText : "text-slate-800"
                        }`}
                      >
                        {s.value}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="grid lg:grid-cols-3 gap-4 md:gap-6">
                {/* Left column: Analytics charts + recent orders */}
                <div className="lg:col-span-2 space-y-4 md:space-y-6">
                  <AnalyticsPanel
                    orders={orders}
                    bookings={bookings}
                    catalog={catalog}
                    theme={theme}
                  />

                  <div className="bg-white/80 backdrop-blur-md p-5 rounded-2xl border border-white shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-semibold text-slate-800">Recent orders</h4>
                      <button
                        onClick={() => setActiveTab("orders")}
                        className={`text-xs font-semibold flex items-center ${theme.accentText}`}
                      >
                        View all <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {orders.length === 0 ? (
                      <p className="text-sm text-slate-400 py-4 text-center">
                        No orders yet. Try the Chat Simulator to place a test order.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {orders.slice(0, 5).map((o, i) => (
                          <div
                            key={o._id || o.id || i}
                            className="flex items-center justify-between py-2.5 text-sm"
                          >
                            <div>
                              <p className="font-medium text-slate-700">
                                {o.customerName || o.customer || o.phone || "Customer"}
                              </p>
                              <p className="text-xs text-slate-400">{o.status}</p>
                            </div>
                            <p className="font-semibold text-slate-800">
                              ₹{o.amount}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right column: attention + setup + vibe */}
                <div className="space-y-4 md:space-y-6">
                  <div className="bg-white/80 backdrop-blur-md p-5 rounded-2xl border border-white shadow-sm">
                    <h4 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-500" />
                      Needs your attention
                    </h4>
                    {pendingOrders.length === 0 ? (
                      <p className="text-sm text-slate-400">Nothing pending 🎉</p>
                    ) : (
                      <button
                        onClick={() => setActiveTab("orders")}
                        className="w-full text-left text-sm bg-amber-50 text-amber-800 rounded-xl px-3 py-2.5 hover:bg-amber-100 transition"
                      >
                        {pendingOrders.length} order
                        {pendingOrders.length > 1 ? "s" : ""} waiting for action
                      </button>
                    )}
                  </div>

                  {setupDone < setupSteps.length && (
                    <div className="bg-white/80 backdrop-blur-md p-5 rounded-2xl border border-white shadow-sm">
                      <h4 className="font-semibold text-slate-800">Get started</h4>
                      <p className="text-xs text-slate-400 mb-3">
                        {setupDone} of {setupSteps.length} done
                      </p>
                      <div className="space-y-2">
                        {setupSteps.map((s) => (
                          <button
                            key={s.label}
                            onClick={() => setActiveTab(s.tab)}
                            className="w-full flex items-center gap-3 text-left text-sm hover:bg-slate-50 rounded-lg px-2 py-1.5 transition"
                          >
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                                s.done
                                  ? "bg-emerald-500 border-emerald-500 text-white"
                                  : "border-slate-300"
                              }`}
                            >
                              {s.done && <Check className="w-3 h-3" />}
                            </span>
                            <span
                              className={
                                s.done ? "text-slate-400 line-through" : "text-slate-700"
                              }
                            >
                              {s.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Vibe / theme switcher */}
                  <div className="flex items-center justify-center gap-2 bg-white/80 border border-slate-200/80 px-3 py-2 rounded-full shadow-sm w-fit mx-auto">
                    <span className="text-[11px] text-slate-400 font-medium">Vibe</span>
                    {Object.entries(themes).map(([key, t]) => (
                      <button
                        key={key}
                        onClick={() => setThemeKey(key)}
                        title={t.name}
                        className={`w-4 h-4 rounded-full ${t.dot} transition-transform ${
                          themeKey === key
                            ? "scale-125 ring-2 ring-offset-1 ring-slate-400"
                            : "opacity-60 hover:opacity-100"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Always mounted (just hidden) so the chat is not lost when switching tabs */}
          <div
            className={
              activeTab === "chat" ? "flex-1 flex flex-col min-h-0" : "hidden"
            }
          >
            <ChatSimulator
              business={business}
              onOrderCreated={(newOrder) =>
                setOrders((prev) => [newOrder, ...prev])
              }
              onBookingCreated={(newBooking) =>
                setBookings((prev) => [newBooking, ...prev])
              }
              onNavigate={setActiveTab}
            />
          </div>

          {activeTab === "inbox" && <InboxPage />}

          {activeTab === "orders" && (
            <OrdersManager
              orders={orders}
              setOrders={setOrders}
              catalog={catalog}
              business={business}
            />
          )}

          {activeTab === "bookings" && (
            <BookingsManager bookings={bookings} setBookings={setBookings} />
          )}

          {activeTab === "customers" && (
            <CustomersPage orders={orders} bookings={bookings} />
          )}

          {activeTab === "catalog" && (
            <CatalogManager
              catalog={catalog}
              setCatalog={setCatalog}
              faqs={faqs}
              setFaqs={setFaqs}
            />
          )}

          {activeTab === "settings" && (
            <BusinessSettings
              business={business}
              setBusiness={setBusiness}
              onWhatsappChange={(status) =>
                setWhatsappConnected(Boolean(status?.connected))
              }
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-lg border-t border-slate-200 px-1 py-1.5 flex items-center justify-around overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center px-2 py-1 rounded-xl shrink-0 transition ${
                isActive ? theme.accentText : "text-slate-400"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold mt-0.5">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Logout confirmation popup */}
      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm px-4"
          onClick={() => setShowLogoutConfirm(false)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 mx-auto rounded-full bg-rose-100 text-rose-500 flex items-center justify-center">
              <LogOut className="w-6 h-6" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-slate-800">Logout?</h3>
            <p className="mt-1 text-sm text-slate-500">
              Are you sure you want to logout?
            </p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowLogoutConfirm(false);
                  handleLogout();
                }}
                className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium bg-rose-500 hover:bg-rose-600 text-white transition"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}