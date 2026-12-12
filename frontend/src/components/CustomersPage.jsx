import { useState, useMemo } from "react";
import {
  Users,
  Search,
  Repeat,
  ShoppingBag,
  Calendar,
  Phone,
  IndianRupee,
  Clock,
  Award,
  ChevronRight,
} from "lucide-react";

const IGNORED_PHONES = new Set(["", "not provided", "via chat", "n/a", "-"]);

const statusStyles = {
  Pending: "bg-amber-100 text-amber-800",
  Confirmed: "bg-emerald-100 text-emerald-800",
  Preparing: "bg-sky-100 text-sky-800",
  Ready: "bg-indigo-100 text-indigo-800",
  Delivered: "bg-emerald-100 text-emerald-800",
  Completed: "bg-slate-200 text-slate-700",
  Cancelled: "bg-rose-100 text-rose-800",
};

function normalizePhone(phone) {
  const raw = String(phone || "").trim();
  if (IGNORED_PHONES.has(raw.toLowerCase())) return "";
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-10) : raw.toLowerCase();
}

function getInitials(name) {
  const parts = String(name || "C").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatDateLabel(ts, fallbackStr) {
  if (ts) {
    const d = new Date(ts * 1000);
    if (!isNaN(d)) {
      return d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    }
  }
  if (fallbackStr) {
    const d = new Date(fallbackStr);
    if (!isNaN(d)) {
      return d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      });
    }
    return String(fallbackStr);
  }
  return "Recently";
}

export default function CustomersPage({ orders, bookings }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all"); // "all" | "repeat" | "orders" | "bookings"
  const [sortBy, setSortBy] = useState("recent"); // "recent" | "spend" | "visits"
  const [selectedKey, setSelectedKey] = useState(null);

  // Build unified customer profiles from orders + bookings
  const customers = useMemo(() => {
    const map = new Map();

    const getOrCreate = (rawName, rawPhone) => {
      const name = String(rawName || "Guest Customer").trim() || "Guest Customer";
      const cleanPhone = String(rawPhone || "").trim();
      const phoneKey = normalizePhone(cleanPhone);
      const nameKey = name.toLowerCase();

      // Match by phone first, otherwise by name
      let key = phoneKey ? `p:${phoneKey}` : `n:${nameKey}`;
      if (!map.has(key) && phoneKey && map.has(`n:${nameKey}`)) {
        key = `n:${nameKey}`;
      }

      if (!map.has(key)) {
        map.set(key, {
          key,
          name,
          phone: IGNORED_PHONES.has(cleanPhone.toLowerCase()) ? "" : cleanPhone,
          orders: [],
          bookings: [],
          totalSpend: 0,
          lastActiveTs: 0,
        });
      }

      const profile = map.get(key);
      if (!profile.phone && !IGNORED_PHONES.has(cleanPhone.toLowerCase())) {
        profile.phone = cleanPhone;
      }
      if (profile.name === "Guest Customer" && name !== "Guest Customer") {
        profile.name = name;
      }
      return profile;
    };

    (orders || []).forEach((o) => {
      const c = getOrCreate(o.customerName, o.customerPhone);
      c.orders.push(o);
      if (o.status !== "Cancelled") {
        c.totalSpend += Number(o.amount || 0);
      }
      const ts = Number(o.createdTimestamp || 0);
      if (ts > c.lastActiveTs) c.lastActiveTs = ts;
    });

    (bookings || []).forEach((b) => {
      const c = getOrCreate(b.customerName, b.customerPhone);
      c.bookings.push(b);
      const ts = Number(b.createdTimestamp || 0);
      if (ts > c.lastActiveTs) c.lastActiveTs = ts;
    });

    return Array.from(map.values()).map((c) => ({
      ...c,
      totalInteractions: c.orders.length + c.bookings.length,
      isRepeat: c.orders.length + c.bookings.length >= 2,
    }));
  }, [orders, bookings]);

  // Summary stats
  const totalCustomers = customers.length;
  const repeatCount = customers.filter((c) => c.isRepeat).length;
  const totalLifetimeSpend = customers.reduce((sum, c) => sum + c.totalSpend, 0);
  const topCustomer = customers.reduce(
    (best, c) => (c.totalSpend > (best?.totalSpend || 0) ? c : best),
    null
  );

  // Filter + search + sort
  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (filter === "repeat" && !c.isRepeat) return false;
        if (filter === "orders" && c.orders.length === 0) return false;
        if (filter === "bookings" && c.bookings.length === 0) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.phone || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "spend") return b.totalSpend - a.totalSpend;
        if (sortBy === "visits") return b.totalInteractions - a.totalInteractions;
        return b.lastActiveTs - a.lastActiveTs;
      });
  }, [customers, search, filter, sortBy]);

  const activeCustomer =
    filteredCustomers.find((c) => c.key === selectedKey) ||
    filteredCustomers[0] ||
    null;

  // Combined chronological history for the selected customer
  const history = useMemo(() => {
    if (!activeCustomer) return [];
    const items = [
      ...activeCustomer.orders.map((o) => ({
        kind: "order",
        id: o.id,
        title: o.itemDetails || "Order",
        amount: Number(o.amount || 0),
        status: o.status || "Pending",
        ts: Number(o.createdTimestamp || 0),
        dateText: formatDateLabel(o.createdTimestamp, o.createdAt),
      })),
      ...activeCustomer.bookings.map((b) => ({
        kind: "booking",
        id: b.id,
        title: b.service || "Appointment",
        status: b.status || "Pending",
        ts: Number(b.createdTimestamp || 0),
        dateText: formatDateLabel(null, b.dateTime),
      })),
    ];
    return items.sort((a, b) => b.ts - a.ts);
  }, [activeCustomer]);

  return (
    <div className="space-y-6">
      {/* Top Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">Total Customers</p>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-1">
            {totalCustomers}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">Repeat Customers</p>
            <Repeat className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-600 mt-1">
            {repeatCount}
          </p>
          {totalCustomers > 0 && (
            <p className="text-[11px] text-slate-400 mt-0.5">
              {Math.round((repeatCount / totalCustomers) * 100)}% return rate
            </p>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">Total Customer Spend</p>
            <IndianRupee className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-1">
            ₹{totalLifetimeSpend.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">Top Customer</p>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-base font-bold text-slate-800 mt-1 truncate">
            {topCustomer ? topCustomer.name : "—"}
          </p>
          {topCustomer && (
            <p className="text-[11px] text-slate-400 mt-0.5">
              ₹{topCustomer.totalSpend.toLocaleString("en-IN")} spent
            </p>
          )}
        </div>
      </div>

      {/* Search + Filter + Sort Bar */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name or phone..."
            className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "all", label: "All" },
            { id: "repeat", label: "Repeat" },
            { id: "orders", label: "Orders" },
            { id: "bookings", label: "Bookings" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                filter === tab.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="recent">Sort: Most Recent</option>
            <option value="spend">Sort: Highest Spend</option>
            <option value="visits">Sort: Most Activity</option>
          </select>
        </div>
      </div>

      {/* Main Split View: Customer List + History */}
      {filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-600">
            {customers.length === 0
              ? "No customers yet"
              : "No matching customers found"}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {customers.length === 0
              ? "Customers are automatically added when they place an order or book an appointment."
              : "Try clearing your search or switching filters."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          {/* Left: Customer List */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden">
            {filteredCustomers.map((c) => {
              const isSelected = activeCustomer?.key === c.key;
              return (
                <button
                  key={c.key}
                  onClick={() => setSelectedKey(c.key)}
                  className={`w-full text-left p-4 flex items-center gap-3 transition ${
                    isSelected
                      ? "bg-emerald-50/70 border-l-4 border-l-emerald-600"
                      : "hover:bg-slate-50 border-l-4 border-l-transparent"
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {getInitials(c.name)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm text-slate-800 truncate">
                        {c.name}
                      </p>
                      {c.isRepeat && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 shrink-0">
                          Repeat
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {c.phone || "Via Chat"}
                    </p>
                    <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-500">
                      <span>{c.orders.length} orders</span>
                      <span>•</span>
                      <span>{c.bookings.length} bookings</span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-slate-800">
                      ₹{c.totalSpend.toLocaleString("en-IN")}
                    </p>
                    <ChevronRight className="w-4 h-4 text-slate-300 ml-auto mt-1" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Customer Profile & History */}
          {activeCustomer && (
            <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Customer Header */}
              <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4 bg-slate-50/60">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-full bg-emerald-600 text-white text-sm font-bold flex items-center justify-center">
                    {getInitials(activeCustomer.name)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-800 text-base">
                        {activeCustomer.name}
                      </h3>
                      {activeCustomer.isRepeat && (
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                          Repeat Customer
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {activeCustomer.phone || "Phone not provided"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-center">
                  <div>
                    <p className="text-[11px] text-slate-400">Total Spend</p>
                    <p className="text-lg font-bold text-emerald-600">
                      ₹{activeCustomer.totalSpend.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="h-8 w-px bg-slate-200" />
                  <div>
                    <p className="text-[11px] text-slate-400">Total Activity</p>
                    <p className="text-lg font-bold text-slate-800">
                      {activeCustomer.totalInteractions}
                    </p>
                  </div>
                </div>
              </div>

              {/* Activity Timeline */}
              <div className="p-5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-4">
                  Order & Booking History ({history.length})
                </h4>

                <div className="space-y-3">
                  {history.map((item) => (
                    <div
                      key={`${item.kind}-${item.id}`}
                      className="p-3.5 rounded-xl border border-slate-200 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`p-2 rounded-lg shrink-0 ${
                            item.kind === "order"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          {item.kind === "order" ? (
                            <ShoppingBag className="w-4 h-4" />
                          ) : (
                            <Calendar className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono text-slate-400">
                              {item.id}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                statusStyles[item.status] ||
                                "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-800 mt-0.5 truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                            <Clock className="w-3 h-3" />
                            {item.dateText}
                          </p>
                        </div>
                      </div>

                      {item.kind === "order" && (
                        <p className="text-sm font-bold text-slate-800 shrink-0">
                          ₹{item.amount.toLocaleString("en-IN")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}