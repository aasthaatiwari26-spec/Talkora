import { useState, useMemo } from "react";
import {
  Plus,
  Trash2,
  Calendar,
  Phone,
  Check,
  X,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { api } from "../api";

const BOOKING_STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"];
const SLOT_WINDOW_MINUTES = 30;

const statusStyles = {
  Pending: "bg-amber-100 text-amber-800",
  Confirmed: "bg-emerald-100 text-emerald-800",
  Completed: "bg-slate-200 text-slate-700",
  Cancelled: "bg-rose-100 text-rose-800",
};

// Returns a Date, or null if the value can't be understood as a date
const parseDate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d) ? null : d;
};

const dayLabel = (d) => {
  if (!d) return "Date not clear";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const diff = Math.round((day - today) / 86400000);
  const base = d.toLocaleDateString([], {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  if (diff === 0) return `Today · ${base}`;
  if (diff === 1) return `Tomorrow · ${base}`;
  if (diff === -1) return `Yesterday · ${base}`;
  return base;
};

const formatTimeOnly = (value) => {
  const d = parseDate(value);
  if (!d) return String(value || "");
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};

export default function BookingsManager({ bookings, setBookings }) {
  const [showForm, setShowForm] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [service, setService] = useState("");
  const [dateTime, setDateTime] = useState("");
  const [filter, setFilter] = useState("All");
  const [slotError, setSlotError] = useState("");

  const sameId = (a, b) => String(a) === String(b);

  // Active (non-cancelled) bookings for slot conflict checks
  const activeBookings = useMemo(
    () => bookings.filter((b) => b.status !== "Cancelled"),
    [bookings]
  );

  // Check if selected dateTime conflicts with an existing booking
  const conflictingBooking = useMemo(() => {
    const target = parseDate(dateTime);
    if (!target) return null;
    return (
      activeBookings.find((b) => {
        const existing = parseDate(b.dateTime);
        if (!existing) return false;
        const diffMinutes = Math.abs(target - existing) / 60000;
        return diffMinutes < SLOT_WINDOW_MINUTES;
      }) || null
    );
  }, [dateTime, activeBookings]);

  // All booked slots on the currently selected date (so owner can see busy times)
  const sameDayBookedSlots = useMemo(() => {
    const target = parseDate(dateTime);
    if (!target) return [];
    const targetDay = target.toDateString();
    return activeBookings
      .filter((b) => {
        const d = parseDate(b.dateTime);
        return d && d.toDateString() === targetDay;
      })
      .sort((a, b) => parseDate(a.dateTime) - parseDate(b.dateTime));
  }, [dateTime, activeBookings]);

  const addBooking = async (e) => {
    e.preventDefault();
    if (!customerName.trim() || !service.trim() || !dateTime) return;
    if (conflictingBooking) return;

    setSlotError("");
    try {
      const savedBooking = await api.createBooking({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || "Not provided",
        service: service.trim(),
        dateTime,
      });
      setBookings((prev) => [savedBooking, ...prev]);
      setCustomerName("");
      setCustomerPhone("");
      setService("");
      setDateTime("");
      setShowForm(false);
    } catch (err) {
      setSlotError(err.message || "Could not create booking");
    }
  };

  const updateStatus = async (id, newStatus) => {
    try {
      await api.updateBookingStatus(id, newStatus);
      setBookings((prev) =>
        prev.map((b) => (sameId(b.id, id) ? { ...b, status: newStatus } : b))
      );
    } catch (err) {
      alert(err.message || "Could not update booking");
    }
  };

  const deleteBooking = async (id) => {
    try {
      await api.deleteBooking(id);
      setBookings((prev) => prev.filter((b) => !sameId(b.id, id)));
    } catch (err) {
      alert("Could not delete booking: " + err.message);
    }
  };

  // ---------- Stats ----------
  const todayStr = new Date().toDateString();
  const todayCount = activeBookings.filter((b) => {
    const d = parseDate(b.dateTime);
    return d && d.toDateString() === todayStr;
  }).length;
  const pendingCount = bookings.filter((b) => b.status === "Pending").length;
  const confirmedCount = bookings.filter((b) => b.status === "Confirmed").length;

  // ---------- Filter, sort, group by day ----------
  const filtered =
    filter === "All" ? bookings : bookings.filter((b) => b.status === filter);

  const sorted = [...filtered].sort((a, b) => {
    const da = parseDate(a.dateTime);
    const db = parseDate(b.dateTime);
    if (da && db) return da - db;
    if (da) return -1;
    if (db) return 1;
    return 0;
  });

  const groups = [];
  sorted.forEach((b) => {
    const d = parseDate(b.dateTime);
    const key = d ? d.toDateString() : "unclear";
    let group = groups.find((g) => g.key === key);
    if (!group) {
      group = { key, label: dayLabel(d), items: [] };
      groups.push(group);
    }
    group.items.push(b);
  });

  return (
    <div className="space-y-6">
      {/* Stats + New button */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid grid-cols-3 gap-3 flex-1 min-w-[280px] max-w-xl">
          {[
            { label: "Today", value: todayCount, style: "text-slate-800" },
            { label: "Pending", value: pendingCount, style: "text-amber-600" },
            { label: "Confirmed", value: confirmedCount, style: "text-emerald-600" },
          ].map((s) => (
            <div
              key={s.label}
              className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3"
            >
              <p className="text-xs text-slate-500">{s.label}</p>
              <p className={`text-xl font-bold ${s.style}`}>{s.value}</p>
            </div>
          ))}
        </div>
        <button
          onClick={() => {
            setShowForm(!showForm);
            setSlotError("");
          }}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium flex items-center gap-1.5 transition"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? "Close" : "New Booking"}
        </button>
      </div>

      {/* Add Booking Form */}
      {showForm && (
        <form
          onSubmit={addBooking}
          className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-emerald-600" />
              <h3 className="font-semibold text-slate-800">
                Add Booking / Appointment
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">
              Double-booking protection active (30-min slot)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer name"
              className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <input
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="WhatsApp number"
              className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <input
              type="text"
              value={service}
              onChange={(e) => setService(e.target.value)}
              placeholder="Service / Booking purpose"
              className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="flex gap-2">
              <input
                type="datetime-local"
                value={dateTime}
                onChange={(e) => {
                  setDateTime(e.target.value);
                  setSlotError("");
                }}
                className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 ${
                  conflictingBooking
                    ? "border-rose-400 bg-rose-50 focus:ring-rose-500"
                    : "border-slate-200 focus:ring-emerald-500"
                }`}
              />
              <button
                type="submit"
                disabled={Boolean(conflictingBooking)}
                className="shrink-0 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium flex items-center gap-1 transition"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </div>

          {/* Live Slot Conflict Warning */}
          {(conflictingBooking || slotError) && (
            <div className="flex items-center gap-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {conflictingBooking
                  ? `Slot conflict: ${formatTimeOnly(
                      conflictingBooking.dateTime
                    )} is already booked by ${
                      conflictingBooking.customerName
                    } (${conflictingBooking.service}). Please pick a different time.`
                  : slotError}
              </span>
            </div>
          )}

          {/* Already Booked Slots on Selected Date */}
          {sameDayBookedSlots.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-slate-500 mb-1.5 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Already booked on this day:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {sameDayBookedSlots.map((b) => (
                  <span
                    key={b.id}
                    className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-600"
                  >
                    {formatTimeOnly(b.dateTime)} · {b.customerName}
                  </span>
                ))}
              </div>
            </div>
          )}
        </form>
      )}

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2">
        {["All", ...BOOKING_STATUSES].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
              filter === status
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {/* Day-wise timeline */}
      {groups.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center text-sm text-slate-400">
          {bookings.length === 0
            ? 'No bookings yet. Click "New Booking" or try the Chat Simulator.'
            : `No ${filter.toLowerCase()} bookings.`}
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <div key={group.key}>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
                {group.label}
              </h4>
              <div className="space-y-3">
                {group.items.map((booking) => {
                  const d = parseDate(booking.dateTime);
                  return (
                    <div
                      key={booking.id}
                      className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center gap-4"
                    >
                      {/* Time */}
                      <div className="sm:w-24 shrink-0 sm:text-center sm:border-r sm:border-slate-100 sm:pr-4">
                        {d ? (
                          <p className="text-lg font-bold text-slate-800">
                            {d.toLocaleTimeString([], {
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-500">
                            {String(booking.dateTime || "No time")}
                          </p>
                        )}
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-slate-800">
                          {booking.customerName}
                        </p>
                        <p className="text-sm text-slate-600">{booking.service}</p>
                        <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3" />
                          {booking.customerPhone}
                        </p>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        {booking.status === "Pending" && (
                          <button
                            onClick={() => updateStatus(booking.id, "Confirmed")}
                            className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white transition"
                          >
                            <Check className="w-3.5 h-3.5" /> Confirm
                          </button>
                        )}
                        {booking.status === "Confirmed" && (
                          <button
                            onClick={() => updateStatus(booking.id, "Completed")}
                            className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-900 text-white transition"
                          >
                            <Check className="w-3.5 h-3.5" /> Mark done
                          </button>
                        )}
                        <select
                          value={booking.status}
                          onChange={(e) => updateStatus(booking.id, e.target.value)}
                          className={`text-xs font-semibold px-2.5 py-1.5 rounded-full focus:outline-none ${
                            statusStyles[booking.status]
                          }`}
                        >
                          {BOOKING_STATUSES.map((opt) => (
                            <option
                              key={opt}
                              value={opt}
                              className="bg-white text-slate-800"
                            >
                              {opt}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => deleteBooking(booking.id)}
                          title="Remove booking"
                          className="p-1.5 text-slate-300 hover:text-red-500 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}