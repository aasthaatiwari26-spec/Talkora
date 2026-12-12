import { useState, useMemo } from "react";
import { TrendingUp, Award, Clock, IndianRupee, ShoppingBag } from "lucide-react";

const TIME_SLOTS = [
  { label: "6–9 AM", start: 6, end: 9 },
  { label: "9–12 PM", start: 9, end: 12 },
  { label: "12–3 PM", start: 12, end: 15 },
  { label: "3–6 PM", start: 15, end: 18 },
  { label: "6–9 PM", start: 18, end: 21 },
  { label: "9–12 AM", start: 21, end: 24 },
];

function getOrderDate(item) {
  if (item?.createdTimestamp) {
    return new Date(item.createdTimestamp * 1000);
  }
  return null;
}

function getHourFromItem(item) {
  const d = getOrderDate(item);
  if (d && !isNaN(d)) return d.getHours();

  if (item?.createdAt) {
    const match = String(item.createdAt).match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if (match) {
      let h = parseInt(match[1], 10);
      const meridiem = match[3].toUpperCase();
      if (meridiem === "PM" && h !== 12) h += 12;
      if (meridiem === "AM" && h === 12) h = 0;
      return h;
    }
  }
  return null;
}

function parseItemDetails(rawDetails, catalog) {
  const text = (rawDetails || "").trim();
  if (!text) return { name: "Custom Order", qty: 1 };

  // Extract leading quantity like "2x Cake" or "2 Cake"
  let qty = 1;
  let cleaned = text;
  const qtyMatch = text.match(/^(\d+)\s*(?:x|×)?\s+(.+)$/i);
  if (qtyMatch) {
    qty = Math.max(1, parseInt(qtyMatch[1], 10) || 1);
    cleaned = qtyMatch[2].trim();
  }

  // Match against catalog item names if possible
  const lower = cleaned.toLowerCase();
  const matched = (catalog || []).find((c) =>
    lower.includes((c.name || "").toLowerCase())
  );

  return {
    name: matched ? matched.name : cleaned.slice(0, 32),
    qty,
  };
}

export default function AnalyticsPanel({ orders, bookings, catalog, theme }) {
  const [chartMode, setChartMode] = useState("revenue"); // "revenue" | "orders"

  const validOrders = useMemo(
    () => orders.filter((o) => o.status !== "Cancelled"),
    [orders]
  );

  // 1. Last 7 days: Revenue & Orders count
  const weeklyData = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - (6 - i));

      let revenue = 0;
      let count = 0;

      validOrders.forEach((o) => {
        const od = getOrderDate(o);
        if (!od || isNaN(od)) return;
        const dayCopy = new Date(od);
        dayCopy.setHours(0, 0, 0, 0);
        if (dayCopy.getTime() === d.getTime()) {
          revenue += Number(o.amount || 0);
          count += 1;
        }
      });

      return {
        label: d.toLocaleDateString("en-IN", { weekday: "short" }),
        dateLabel: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        revenue,
        count,
      };
    });
  }, [validOrders]);

  const weeklyRevenueTotal = weeklyData.reduce((sum, d) => sum + d.revenue, 0);
  const weeklyOrderTotal = weeklyData.reduce((sum, d) => sum + d.count, 0);
  const maxWeeklyValue = Math.max(
    ...weeklyData.map((d) => (chartMode === "revenue" ? d.revenue : d.count)),
    1
  );

  const avgOrderValue =
    validOrders.length > 0
      ? Math.round(
          validOrders.reduce((sum, o) => sum + Number(o.amount || 0), 0) /
            validOrders.length
        )
      : 0;

  // 2. Top selling items
  const topItems = useMemo(() => {
    const map = new Map();

    validOrders.forEach((o) => {
      const { name, qty } = parseItemDetails(o.itemDetails, catalog);
      const key = name.toLowerCase();
      const existing = map.get(key) || { name, units: 0, revenue: 0 };
      existing.units += qty;
      existing.revenue += Number(o.amount || 0);
      map.set(key, existing);
    });

    return Array.from(map.values())
      .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
      .slice(0, 5);
  }, [validOrders, catalog]);

  const maxItemUnits = Math.max(...topItems.map((i) => i.units), 1);

  // 3. Busiest time slots (Orders + Bookings combined)
  const busiestSlots = useMemo(() => {
    const counts = TIME_SLOTS.map((slot) => ({ ...slot, count: 0 }));
    const combined = [...validOrders, ...(bookings || [])];

    combined.forEach((entry) => {
      const h = getHourFromItem(entry);
      if (h === null) return;
      const slot = counts.find((s) => h >= s.start && h < s.end);
      if (slot) slot.count += 1;
    });

    return counts;
  }, [validOrders, bookings]);

  const maxSlotCount = Math.max(...busiestSlots.map((s) => s.count), 1);
  const peakSlot = busiestSlots.reduce(
    (best, cur) => (cur.count > best.count ? cur : best),
    { label: "—", count: 0 }
  );

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Weekly Revenue & Orders Chart */}
      <div className="bg-white/80 backdrop-blur-md p-5 rounded-2xl border border-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h4 className="font-semibold text-slate-800 flex items-center gap-2">
              <TrendingUp className={`w-4 h-4 ${theme.accentText}`} />
              Weekly Performance
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              {chartMode === "revenue"
                ? `₹${weeklyRevenueTotal.toLocaleString("en-IN")} earned in the last 7 days`
                : `${weeklyOrderTotal} order${weeklyOrderTotal === 1 ? "" : "s"} in the last 7 days`}
              {avgOrderValue > 0 && ` • Avg. order ₹${avgOrderValue}`}
            </p>
          </div>

          <div className="inline-flex bg-slate-100 p-1 rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => setChartMode("revenue")}
              className={`px-3 py-1 rounded-md flex items-center gap-1 transition ${
                chartMode === "revenue"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <IndianRupee className="w-3 h-3" /> Revenue
            </button>
            <button
              type="button"
              onClick={() => setChartMode("orders")}
              className={`px-3 py-1 rounded-md flex items-center gap-1 transition ${
                chartMode === "orders"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <ShoppingBag className="w-3 h-3" /> Orders
            </button>
          </div>
        </div>

        <div className="flex items-end justify-between gap-2 h-36 pt-2">
          {weeklyData.map((d) => {
            const val = chartMode === "revenue" ? d.revenue : d.count;
            const heightPx = Math.max((val / maxWeeklyValue) * 92, 4);
            return (
              <div
                key={d.dateLabel}
                title={`${d.dateLabel}: ₹${d.revenue} (${d.count} orders)`}
                className="flex-1 flex flex-col items-center gap-1.5 group"
              >
                <span className="text-[10px] font-medium text-slate-500 truncate max-w-full">
                  {val > 0
                    ? chartMode === "revenue"
                      ? `₹${val}`
                      : val
                    : ""}
                </span>
                <div
                  className={`w-full max-w-[44px] rounded-t-lg bg-gradient-to-t ${theme.orbGradient} transition-all duration-500 group-hover:opacity-90`}
                  style={{
                    height: `${heightPx}px`,
                    opacity: val > 0 ? 1 : 0.18,
                  }}
                />
                <span className="text-[11px] text-slate-500 font-medium">
                  {d.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Top Selling Items + Busiest Time */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        {/* Top Selling Items */}
        <div className="bg-white/80 backdrop-blur-md p-5 rounded-2xl border border-white shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h4 className="font-semibold text-slate-800 flex items-center gap-2">
              <Award className={`w-4 h-4 ${theme.accentText}`} />
              Top Selling Items
            </h4>
            <span className="text-[11px] text-slate-400">By units sold</span>
          </div>

          {topItems.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No sales data yet. Completed orders will appear here.
            </p>
          ) : (
            <div className="space-y-3.5">
              {topItems.map((item, idx) => {
                const widthPct = Math.max((item.units / maxItemUnits) * 100, 8);
                return (
                  <div key={item.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 truncate pr-2">
                        {idx + 1}. {item.name}
                      </span>
                      <span className="text-slate-500 shrink-0">
                        <strong className="text-slate-800">{item.units}</strong>{" "}
                        sold
                        {item.revenue > 0 && ` • ₹${item.revenue}`}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${theme.orbGradient} transition-all duration-500`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Busiest Time */}
        <div className="bg-white/80 backdrop-blur-md p-5 rounded-2xl border border-white shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h4 className="font-semibold text-slate-800 flex items-center gap-2">
              <Clock className={`w-4 h-4 ${theme.accentText}`} />
              Busiest Time
            </h4>
            {peakSlot.count > 0 && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                Peak: {peakSlot.label}
              </span>
            )}
          </div>

          {peakSlot.count === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              Not enough orders or bookings yet to detect peak hours.
            </p>
          ) : (
            <div className="flex items-end justify-between gap-2 h-32 pt-2">
              {busiestSlots.map((slot) => {
                const isPeak = slot.count === peakSlot.count && slot.count > 0;
                const heightPx = Math.max((slot.count / maxSlotCount) * 80, 4);
                return (
                  <div
                    key={slot.label}
                    title={`${slot.label}: ${slot.count} orders/bookings`}
                    className="flex-1 flex flex-col items-center gap-1.5"
                  >
                    <span className="text-[10px] font-medium text-slate-500">
                      {slot.count || ""}
                    </span>
                    <div
                      className={`w-full max-w-[34px] rounded-t-lg transition-all duration-500 ${
                        isPeak
                          ? `bg-gradient-to-t ${theme.orbGradient}`
                          : "bg-slate-300"
                      }`}
                      style={{
                        height: `${heightPx}px`,
                        opacity: slot.count > 0 ? 1 : 0.25,
                      }}
                    />
                    <span className="text-[10px] text-slate-500 text-center leading-tight">
                      {slot.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}