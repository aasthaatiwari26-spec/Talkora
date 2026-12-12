import { useState, useRef, useEffect } from "react";
import {
  Send,
  Bot,
  CheckCheck,
  ShoppingBag,
  Calendar,
  User,
  Trash2,
  ArrowRight,
  PauseCircle,
  QrCode,
  Copy,
  Check,
  ExternalLink,
} from "lucide-react";
import { api } from "../api";

const STORAGE_KEY = "talkora_chat_v1";

const quickPrompts = [
  "Show me your products & prices",
  "Order 1 item from catalog",
  "Book an appointment for tomorrow 5 PM",
  "How can I pay?",
];

const getCurrentTime = () =>
  new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const welcomeMsg = (text) => ({
  id: Date.now(),
  sender: "bot",
  text,
  time: getCurrentTime(),
  isWelcome: true,
});

const formatDateTime = (value) => {
  const d = new Date(value);
  return isNaN(d)
    ? String(value || "")
    : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
};

const loadSaved = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export default function ChatSimulator({
  business,
  onOrderCreated,
  onBookingCreated,
  onNavigate,
}) {
  const [customerName, setCustomerName] = useState(
    () => loadSaved()?.customerName || "Guest Customer"
  );
  const [messages, setMessages] = useState(() => {
    const saved = loadSaved();
    if (saved?.messages?.length) return saved.messages;
    return [welcomeMsg(business.welcomeMessage)];
  });
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  const isBotEnabled = business.botEnabled !== false;

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].isWelcome
        ? [welcomeMsg(business.welcomeMessage)]
        : prev
    );
  }, [business.welcomeMessage]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ customerName, messages: messages.slice(-100) })
      );
    } catch {
      // ignore storage errors
    }
  }, [messages, customerName]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  const clearChat = () => {
    setMessages([welcomeMsg(business.welcomeMessage)]);
  };

  const copyText = (text, key) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSend = async (customText) => {
    const textToSend = (customText ?? input).trim();
    if (!textToSend || isTyping) return;

    const activeCustomer = customerName.trim() || "Guest Customer";

    const userMsg = {
      id: Date.now(),
      sender: "user",
      text: textToSend,
      time: getCurrentTime(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsTyping(true);

    try {
      const data = await api.sendChat(textToSend, activeCustomer);

      if (data.botSkipped) {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            sender: "system",
            text:
              data.reason === "bot_off"
                ? "Bot is currently OFF. Message saved to Inbox for the owner."
                : "Owner has taken over this chat. Bot is paused — message saved to Inbox.",
            time: getCurrentTime(),
          },
        ]);
        return;
      }

      let badge = null;
      if (data.createdOrder) {
        const o = data.createdOrder;
        onOrderCreated?.(o);
        badge = {
          type: "order",
          id: o.id,
          title: o.itemDetails || "Your order",
          name: o.customerName,
          amount: o.amount,
          payment: data.payment || null,
        };
      } else if (data.createdBooking) {
        const b = data.createdBooking;
        onBookingCreated?.(b);
        badge = {
          type: "booking",
          id: b.id,
          title: b.service || "Your booking",
          name: b.customerName,
          dateTime: b.dateTime,
        };
      }

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: "bot",
          text: data.reply,
          badge,
          time: getCurrentTime(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: "bot",
          text: `⚠️ Could not connect to backend: ${err.message}`,
          time: getCurrentTime(),
        },
      ]);
    } finally {
      setIsTyping(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto h-[calc(100vh-11rem)] md:h-[calc(100vh-9rem)] flex flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="bg-emerald-700 text-white px-5 py-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
            <Bot className="w-6 h-6 text-white" />
            <span
              className={`absolute bottom-0 right-0 w-3 h-3 border-2 border-emerald-700 rounded-full ${
                isBotEnabled ? "bg-lime-300" : "bg-slate-400"
              }`}
            />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold leading-tight truncate">{business.name}</h3>
            <p className="text-xs text-emerald-100 truncate">
              {isTyping
                ? "typing..."
                : isBotEnabled
                ? `Online • ${business.category}`
                : "Bot OFF • Saving messages to Inbox"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`hidden sm:flex text-xs px-3 py-1 rounded-full items-center gap-1.5 ${
              isBotEnabled ? "bg-emerald-800/70" : "bg-amber-500/25 text-amber-100"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isBotEnabled ? "bg-lime-300 animate-pulse" : "bg-amber-300"
              }`}
            />
            {isBotEnabled ? "AI Agent Live" : "Bot OFF"}
          </span>
          <button
            onClick={clearChat}
            title="Clear chat"
            className="p-2 rounded-full bg-emerald-800/60 hover:bg-emerald-800 transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Customer Name Bar */}
      <div className="bg-emerald-50/70 border-b border-emerald-100 px-4 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-emerald-800 font-medium shrink-0">
          <User className="w-3.5 h-3.5" />
          <span>Chatting as:</span>
        </div>
        <input
          type="text"
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="Enter customer name..."
          className="flex-1 max-w-xs bg-white border border-emerald-200 rounded-lg px-3 py-1 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      </div>

      {/* Messages */}
      <div className="flex-1 p-4 md:p-6 overflow-y-auto bg-[#efeae2] space-y-3">
        {messages.map((msg) => {
          if (msg.sender === "system") {
            return (
              <div key={msg.id} className="flex justify-center">
                <div className="max-w-[90%] bg-amber-50/95 border border-amber-200 text-amber-900 text-xs px-3.5 py-2 rounded-xl shadow-sm flex flex-wrap items-center justify-center gap-2 text-center">
                  <PauseCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>{msg.text}</span>
                  {onNavigate && (
                    <button
                      onClick={() => onNavigate("inbox")}
                      className="font-semibold underline text-amber-800 hover:text-amber-950"
                    >
                      Open Inbox
                    </button>
                  )}
                </div>
              </div>
            );
          }

          const isUser = msg.sender === "user";
          const payment = msg.badge?.payment;

          return (
            <div
              key={msg.id}
              className={`flex ${isUser ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] md:max-w-[75%] rounded-2xl px-4 py-2.5 shadow-sm text-sm whitespace-pre-line ${
                  isUser
                    ? "bg-[#d9fdd3] text-slate-900 rounded-tr-none"
                    : "bg-white text-slate-800 rounded-tl-none"
                }`}
              >
                <p>{msg.text}</p>

                {/* Order / Booking confirmation card */}
                {msg.badge && (
                  <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50 overflow-hidden">
                    <div className="flex items-center gap-2 px-3 py-2 bg-emerald-100/70 text-emerald-800 text-xs font-semibold">
                      {msg.badge.type === "order" ? (
                        <ShoppingBag className="w-3.5 h-3.5" />
                      ) : (
                        <Calendar className="w-3.5 h-3.5" />
                      )}
                      {msg.badge.type === "order"
                        ? "Order confirmed"
                        : "Booking confirmed"}
                      <span className="ml-auto font-mono text-[10px] text-emerald-600">
                        {msg.badge.id}
                      </span>
                    </div>
                    <div className="px-3 py-2 text-xs text-slate-700 space-y-0.5">
                      <p className="font-medium">{msg.badge.title}</p>
                      <p className="text-slate-500">
                        {msg.badge.name}
                        {msg.badge.type === "order"
                          ? ` · ₹${msg.badge.amount}`
                          : msg.badge.dateTime
                          ? ` · ${formatDateTime(msg.badge.dateTime)}`
                          : ""}
                      </p>
                    </div>

                    {/* UPI QR & Payment Link section */}
                    {payment && (payment.upiUri || payment.paymentLink) && (
                      <div className="px-3 py-3 bg-white border-t border-emerald-200 space-y-2.5">
                        <p className="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
                          <QrCode className="w-3.5 h-3.5 text-emerald-600" />
                          Pay ₹{msg.badge.amount} via UPI
                        </p>

                        {payment.upiUri && (
                          <div className="flex items-center gap-3">
                            <img
                              src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(
                                payment.upiUri
                              )}`}
                              alt="UPI Payment QR"
                              className="w-24 h-24 rounded-lg border border-slate-200 p-1 bg-white shrink-0"
                            />
                            <div className="min-w-0 space-y-1.5">
                              <p className="text-[11px] text-slate-500">
                                Scan with GPay, PhonePe, or Paytm
                              </p>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700 truncate">
                                  {payment.upiId}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => copyText(payment.upiId, msg.id)}
                                  className="p-1 text-slate-500 hover:text-emerald-600 transition"
                                  title="Copy UPI ID"
                                >
                                  {copiedId === msg.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {payment.paymentLink && (
                          <a
                            href={payment.paymentLink}
                            target="_blank"
                            rel="noreferrer"
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                          >
                            Pay Online <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    )}

                    {onNavigate && (
                      <button
                        onClick={() =>
                          onNavigate(msg.badge.type === "order" ? "orders" : "bookings")
                        }
                        className="w-full flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 border-t border-emerald-200 transition"
                      >
                        View in {msg.badge.type === "order" ? "Orders" : "Bookings"}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-500">
                  <span>{msg.time}</span>
                  {isUser && <CheckCheck className="w-3.5 h-3.5 text-sky-500" />}
                </div>
              </div>
            </div>
          );
        })}

        {/* Typing dots */}
        {isTyping && (
          <div className="flex justify-start">
            <div className="bg-white px-4 py-3 rounded-2xl rounded-tl-none shadow-sm flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" />
              <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:150ms]" />
              <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:300ms]" />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Test Prompts */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {quickPrompts.map((prompt) => (
          <button
            key={prompt}
            onClick={() => handleSend(prompt)}
            disabled={isTyping}
            className="shrink-0 text-xs bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 px-3 py-1.5 rounded-full transition disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-3 md:p-4 bg-white border-t border-slate-200 flex items-center gap-2.5"
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a message as a customer..."
          className="flex-1 bg-slate-100 rounded-full px-4 md:px-5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <button
          type="submit"
          disabled={isTyping || !input.trim()}
          className="p-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-full transition"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
}