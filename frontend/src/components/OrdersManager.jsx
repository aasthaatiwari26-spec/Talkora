import { useState } from "react";
import {
  Plus,
  Trash2,
  ShoppingBag,
  Phone,
  X,
  QrCode,
  Copy,
  Check,
  ExternalLink,
} from "lucide-react";
import { api } from "../api";

// Status values are the same as before, so the backend keeps working.
// "title" is only the label shown on the board.
const COLUMNS = [
  {
    status: "Pending",
    title: "New",
    dot: "bg-amber-400",
    head: "text-amber-700",
    zone: "bg-amber-50/70 border-amber-200",
  },
  {
    status: "In Progress",
    title: "In Progress",
    dot: "bg-sky-400",
    head: "text-sky-700",
    zone: "bg-sky-50/70 border-sky-200",
  },
  {
    status: "Completed",
    title: "Completed",
    dot: "bg-emerald-500",
    head: "text-emerald-700",
    zone: "bg-emerald-50/70 border-emerald-200",
  },
];

const CANCELLED = {
  status: "Cancelled",
  title: "Cancelled",
  dot: "bg-rose-400",
  head: "text-rose-700",
  zone: "bg-rose-50/70 border-rose-200",
};

const ALL_STATUSES = [...COLUMNS, CANCELLED].map((c) => c.status);

function buildUpiUri(business, order) {
  const upiId = (business?.upiId || "").trim();
  if (!upiId) return "";
  const bizName = (business?.name || "Talkora").trim();
  const amount = Number(order?.amount || 0);
  let params = `pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
    bizName
  )}&cu=INR&tn=${encodeURIComponent(`Order ${order?.id || ""}`)}`;
  if (amount > 0) {
    params += `&am=${amount.toFixed(2)}`;
  }
  return `upi://pay?${params}`;
}

export default function OrdersManager({ orders, setOrders, catalog, business }) {
  const [showForm, setShowForm] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [itemDetails, setItemDetails] = useState("");
  const [amount, setAmount] = useState("");

  const [draggingId, setDraggingId] = useState(null);
  const [overStatus, setOverStatus] = useState(null);

  const [paymentOrder, setPaymentOrder] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);

  const sameId = (a, b) => String(a) === String(b);

  const hasPaymentSetup = Boolean(
    business?.upiId?.trim() || business?.paymentLink?.trim()
  );

  const copyText = (text, key) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSelectCatalogItem = (e) => {
    const selected = catalog.find((item) => String(item.id) === e.target.value);
    if (selected) {
      setItemDetails(selected.name);
      setAmount(selected.price);
    }
  };

  const addOrder = async (e) => {
    e.preventDefault();
    if (!customerName.trim() || !itemDetails.trim()) return;

    try {
      const savedOrder = await api.createOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || "Not provided",
        itemDetails: itemDetails.trim(),
        amount: Number(amount) || 0,
      });
      setOrders((prev) => [savedOrder, ...prev]);
      setCustomerName("");
      setCustomerPhone("");
      setItemDetails("");
      setAmount("");
      setShowForm(false);
    } catch (err) {
      alert("Could not create order: " + err.message);
    }
  };

  const moveOrder = async (id, newStatus) => {
    const order = orders.find((o) => sameId(o.id, id));
    if (!order || order.status === newStatus) return;
    const oldStatus = order.status;

    setOrders((prev) =>
      prev.map((o) => (sameId(o.id, id) ? { ...o, status: newStatus } : o))
    );

    try {
      await api.updateOrderStatus(order.id, newStatus);
    } catch (err) {
      setOrders((prev) =>
        prev.map((o) => (sameId(o.id, id) ? { ...o, status: oldStatus } : o))
      );
      alert("Could not update status: " + err.message);
    }
  };

  const deleteOrder = async (id) => {
    try {
      await api.deleteOrder(id);
      setOrders((prev) => prev.filter((order) => !sameId(order.id, id)));
    } catch (err) {
      alert("Could not delete order: " + err.message);
    }
  };

  const handleDrop = (e, status) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    setOverStatus(null);
    setDraggingId(null);
    if (id) moveOrder(id, status);
  };

  const renderCard = (order) => (
    <div
      key={order.id}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", String(order.id));
        e.dataTransfer.effectAllowed = "move";
        setDraggingId(order.id);
      }}
      onDragEnd={() => {
        setDraggingId(null);
        setOverStatus(null);
      }}
      className={`bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm cursor-grab active:cursor-grabbing hover:shadow-md transition ${
        sameId(draggingId, order.id) ? "opacity-40" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-slate-800 text-sm truncate">
            {order.customerName}
          </p>
          <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
            <Phone className="w-3 h-3" />
            {order.customerPhone}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setPaymentOrder(order)}
            title="Show UPI QR / Payment Link"
            className="p-1 text-slate-400 hover:text-emerald-600 transition"
          >
            <QrCode className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => deleteOrder(order.id)}
            title="Delete order"
            className="p-1 text-slate-300 hover:text-red-500 transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <p className="text-sm text-slate-700 mt-2.5">{order.itemDetails}</p>

      <div className="flex items-center justify-between mt-3">
        <span className="font-bold text-slate-800">₹{order.amount}</span>
        <span className="text-[11px] text-slate-400">{order.createdAt}</span>
      </div>

      {/* Dropdown = backup for phones where drag & drop doesn't work */}
      <select
        value={order.status}
        onChange={(e) => moveOrder(order.id, e.target.value)}
        className="mt-3 w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 text-slate-600 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
      >
        {ALL_STATUSES.map((s) => (
          <option key={s} value={s}>
            Move to: {s}
          </option>
        ))}
      </select>
    </div>
  );

  const renderColumn = (col, extraClass = "") => {
    const colOrders = orders.filter(
      (o) =>
        o.status === col.status ||
        (col.status === "Pending" && !ALL_STATUSES.includes(o.status))
    );
    const total = colOrders.reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
    const isOver = overStatus === col.status;

    return (
      <div
        key={col.status}
        onDragOver={(e) => {
          e.preventDefault();
          setOverStatus(col.status);
        }}
        onDragLeave={() => setOverStatus(null)}
        onDrop={(e) => handleDrop(e, col.status)}
        className={`rounded-2xl border p-3 transition ${col.zone} ${
          isOver ? "ring-2 ring-slate-400 scale-[1.01]" : ""
        } ${extraClass}`}
      >
        <div className="flex items-center justify-between px-1 pb-3">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
            <h4 className={`font-semibold text-sm ${col.head}`}>{col.title}</h4>
            <span className="text-xs bg-white/80 text-slate-500 rounded-full px-2 py-0.5">
              {colOrders.length}
            </span>
          </div>
          <span className="text-xs text-slate-500 font-medium">₹{total}</span>
        </div>

        <div className="space-y-3 min-h-[120px]">
          {colOrders.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              Drop an order here
            </p>
          ) : (
            colOrders.map(renderCard)
          )}
        </div>
      </div>
    );
  };

  const modalUpiUri = paymentOrder ? buildUpiUri(business, paymentOrder) : "";
  const whatsappPayMsg = paymentOrder
    ? [
        `Hi ${paymentOrder.customerName}!`,
        `Order ${paymentOrder.id}: ${paymentOrder.itemDetails}`,
        `Total Amount: ₹${paymentOrder.amount}`,
        business?.upiId ? `UPI ID: ${business.upiId}` : "",
        business?.paymentLink ? `Pay here: ${business.paymentLink}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  return (
    <div className="space-y-6">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          Drag a card to another column to update its status.
        </p>
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium flex items-center gap-1.5 transition"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? "Close" : "New Order"}
        </button>
      </div>

      {/* Add Order Form */}
      {showForm && (
        <form
          onSubmit={addOrder}
          className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-emerald-600" />
              <h3 className="font-semibold text-slate-800">Add New Order</h3>
            </div>
            {catalog.length > 0 && (
              <select
                onChange={handleSelectCatalogItem}
                defaultValue=""
                className="text-xs border border-slate-200 rounded-lg px-3 py-1.5 text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="" disabled>
                  Quick-fill from Catalog...
                </option>
                {catalog.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} (₹{item.price})
                  </option>
                ))}
              </select>
            )}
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
              value={itemDetails}
              onChange={(e) => setItemDetails(e.target.value)}
              placeholder="Item / Order details"
              className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="flex gap-2">
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount (₹)"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                className="shrink-0 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium flex items-center gap-1 transition"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Kanban board */}
      {orders.length === 0 && !showForm ? (
        <div className="bg-white rounded-xl border border-slate-200 text-center py-14 text-sm text-slate-400">
          No orders yet. Click "New Order" or try the Chat Simulator.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            {COLUMNS.map((col) => renderColumn(col))}
          </div>

          {/* Cancelled orders kept separate at the bottom */}
          {renderColumn(CANCELLED)}
        </>
      )}

      {/* Payment QR / Link Modal */}
      {paymentOrder && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm px-4"
          onClick={() => setPaymentOrder(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-emerald-600" />
                <h3 className="font-semibold text-slate-800">Payment Details</h3>
              </div>
              <button
                onClick={() => setPaymentOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-0.5 border border-slate-200">
              <p className="font-semibold text-slate-800">
                {paymentOrder.customerName} · {paymentOrder.id}
              </p>
              <p className="text-slate-600">{paymentOrder.itemDetails}</p>
              <p className="text-base font-bold text-emerald-700 pt-1">
                ₹{paymentOrder.amount}
              </p>
            </div>

            {!hasPaymentSetup ? (
              <div className="text-center py-4 space-y-2">
                <p className="text-sm text-slate-600">
                  No UPI ID or payment link saved yet.
                </p>
                <p className="text-xs text-slate-400">
                  Go to <strong>Business Settings → Payments & UPI QR</strong> to add your UPI ID.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {modalUpiUri && (
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                        modalUpiUri
                      )}`}
                      alt="Order UPI QR"
                      className="w-44 h-44 rounded-xl border border-slate-200 p-2 bg-white"
                    />
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono bg-slate-100 px-2.5 py-1 rounded text-slate-700">
                        {business.upiId}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(business.upiId, "upi")}
                        className="text-xs text-emerald-700 hover:text-emerald-800 font-medium flex items-center gap-1"
                      >
                        {copiedKey === "upi" ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => copyText(whatsappPayMsg, "msg")}
                    className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    {copiedKey === "msg" ? (
                      <>
                        <Check className="w-4 h-4" /> Payment Message Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" /> Copy WhatsApp Payment Message
                      </>
                    )}
                  </button>

                  {business?.paymentLink && (
                    <a
                      href={business.paymentLink}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                    >
                      Open Payment Link <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}