import { useState, useEffect, useRef } from "react";
import {
  Search,
  Send,
  ArrowLeft,
  Bot,
  ShoppingBag,
  Calendar,
  MessageSquare,
  Trash2,
  PauseCircle,
  PlayCircle,
  Phone,
  AlertCircle,
} from "lucide-react";
import { api } from "../api";

const formatListTime = (ts) => {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  if (d.toDateString() === new Date().toDateString()) {
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
};

const formatDateTime = (value) => {
  const d = new Date(value);
  return isNaN(d)
    ? String(value || "")
    : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
};

const formatPhone = (phone) => {
  if (!phone) return "";
  const raw = String(phone).trim();
  if (/^\d{8,15}$/.test(raw)) return `+${raw}`;
  return raw;
};

export default function Inbox() {
  const [conversations, setConversations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeId, setActiveId] = useState(null);
  const [showThread, setShowThread] = useState(false);
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState("");
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [togglingBot, setTogglingBot] = useState(false);
  const bottomRef = useRef(null);

  const loadConversations = async () => {
    try {
      const data = await api.getConversations();
      setConversations(data);
    } catch (err) {
      console.error("Could not load conversations:", err);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadConversations();
    const timer = setInterval(loadConversations, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    setReplyError("");

    const load = async () => {
      try {
        const data = await api.getConversationMessages(activeId);
        if (!cancelled) setMessages(data);
      } catch (err) {
        console.error("Could not load messages:", err);
      }
    };

    setMessages([]);
    load().then(loadConversations);
    const timer = setInterval(load, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const activeConvo = conversations.find((c) => c.id === activeId);

  const filtered = conversations.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.customerName.toLowerCase().includes(q) ||
      String(c.customerPhone || "").toLowerCase().includes(q)
    );
  });

  const openConversation = (id) => {
    setActiveId(id);
    setShowThread(true);
  };

  const sendReply = async (e) => {
    e.preventDefault();
    const text = reply.trim();
    if (!text || !activeId || sending) return;
    setSending(true);
    setReplyError("");
    try {
      const saved = await api.replyToConversation(activeId, text);
      setMessages((prev) => [...prev, saved]);
      setReply("");
      setConversations((prev) =>
        prev.map((c) => (c.id === activeId ? { ...c, botPaused: true } : c))
      );
      loadConversations();
    } catch (err) {
      setReplyError(err.message || "Could not send reply.");
    } finally {
      setSending(false);
    }
  };

  const toggleBotPause = async () => {
    if (!activeConvo || togglingBot) return;
    const nextPaused = !activeConvo.botPaused;
    setTogglingBot(true);
    try {
      await api.toggleConversationBot(activeConvo.id, nextPaused);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvo.id ? { ...c, botPaused: nextPaused } : c
        )
      );
    } catch (err) {
      alert("Could not update bot state: " + err.message);
    } finally {
      setTogglingBot(false);
    }
  };

  const deleteConversation = async () => {
    if (!activeConvo) return;
    if (!window.confirm(`Delete the whole chat with ${activeConvo.customerName}?`)) return;
    try {
      await api.deleteConversation(activeConvo.id);
      setConversations((prev) => prev.filter((c) => c.id !== activeConvo.id));
      setActiveId(null);
      setMessages([]);
      setShowThread(false);
    } catch (err) {
      alert("Could not delete chat: " + err.message);
    }
  };

  return (
    <div className="h-[calc(100vh-11rem)] md:h-[calc(100vh-9rem)] flex bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      {/* ---------- Left: conversation list ---------- */}
      <div
        className={`w-full md:w-80 md:border-r border-slate-200 flex-col shrink-0 ${
          showThread ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="p-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 mb-3">Conversations</h3>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or phone..."
              className="w-full pl-9 pr-3 py-2 bg-slate-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loadingList ? (
            <p className="text-sm text-slate-400 text-center py-10">Loading...</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-slate-400 text-center px-6 py-10">
              {conversations.length === 0
                ? "No conversations yet. Send a message on WhatsApp or in the Chat Simulator."
                : "No customers match your search."}
            </p>
          ) : (
            filtered.map((c) => {
              const isWA = c.channel === "whatsapp";
              return (
                <button
                  key={c.id}
                  onClick={() => openConversation(c.id)}
                  className={`w-full text-left px-4 py-3 flex items-center gap-3 border-b border-slate-50 transition ${
                    c.id === activeId ? "bg-emerald-50" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-semibold flex items-center justify-center shrink-0">
                    {c.customerName.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium text-sm text-slate-800 truncate flex items-center gap-1.5">
                        <span className="truncate">{c.customerName}</span>
                        {isWA && (
                          <span className="shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                            WA
                          </span>
                        )}
                        {c.botPaused && (
                          <span className="shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">
                            Manual
                          </span>
                        )}
                      </p>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatListTime(c.lastMessageAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-slate-500 truncate">
                        {c.lastMessage || "No messages"}
                      </p>
                      {c.unreadCount > 0 && c.id !== activeId && (
                        <span className="shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center">
                          {c.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* ---------- Right: chat thread ---------- */}
      <div className={`flex-1 min-w-0 flex-col ${showThread ? "flex" : "hidden md:flex"}`}>
        {!activeConvo ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-3">
            <MessageSquare className="w-10 h-10" />
            <p className="text-sm">Select a conversation to read the chat</p>
          </div>
        ) : (
          <>
            {/* Thread header */}
            <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
              <button
                onClick={() => setShowThread(false)}
                className="md:hidden p-1.5 -ml-1 text-slate-500"
                title="Back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-semibold flex items-center justify-center shrink-0">
                {activeConvo.customerName.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-slate-800 truncate">
                  {activeConvo.customerName}
                </p>
                <p className="text-xs text-slate-400 flex items-center gap-1.5 truncate">
                  {activeConvo.channel === "whatsapp" ? (
                    <>
                      <span className="text-emerald-600 font-medium">WhatsApp</span>
                      <span>•</span>
                      <Phone className="w-3 h-3 shrink-0" />
                      <span className="font-mono">
                        {formatPhone(activeConvo.customerPhone)}
                      </span>
                    </>
                  ) : (
                    "Chat Simulator"
                  )}
                </p>
              </div>

              {/* Pause / Resume Bot Toggle */}
              <button
                onClick={toggleBotPause}
                disabled={togglingBot}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  activeConvo.botPaused
                    ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                }`}
              >
                {activeConvo.botPaused ? (
                  <>
                    <PlayCircle className="w-3.5 h-3.5" />
                    Resume Bot
                  </>
                ) : (
                  <>
                    <PauseCircle className="w-3.5 h-3.5" />
                    Bot Active
                  </>
                )}
              </button>

              <button
                onClick={deleteConversation}
                title="Delete chat"
                className="p-2 text-slate-300 hover:text-red-500 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {/* Takeover banner */}
            {activeConvo.botPaused && (
              <div className="px-4 py-2 bg-amber-50 border-b border-amber-100 flex items-center justify-between gap-2 text-xs text-amber-800">
                <span>
                  Owner takeover active — AI bot is paused for this customer.
                </span>
                <button
                  onClick={toggleBotPause}
                  className="font-semibold underline hover:text-amber-900 shrink-0"
                >
                  Resume Bot
                </button>
              </div>
            )}

            {/* Messages */}
            <div className="flex-1 overflow-y-auto bg-[#efeae2] p-4 space-y-3">
              {messages.map((m) => {
                const isCustomer = m.sender === "customer";
                const isOwner = m.sender === "owner";
                return (
                  <div
                    key={m.id}
                    className={`flex ${isCustomer ? "justify-start" : "justify-end"}`}
                  >
                    <div
                      className={`max-w-[85%] md:max-w-[70%] rounded-2xl px-4 py-2.5 shadow-sm text-sm whitespace-pre-line ${
                        isCustomer
                          ? "bg-white text-slate-800 rounded-tl-none"
                          : isOwner
                          ? "bg-emerald-600 text-white rounded-tr-none"
                          : "bg-[#d9fdd3] text-slate-900 rounded-tr-none"
                      }`}
                    >
                      {!isCustomer && (
                        <p
                          className={`text-[10px] font-semibold mb-0.5 flex items-center gap-1 ${
                            isOwner ? "text-emerald-100" : "text-emerald-700"
                          }`}
                        >
                          {isOwner ? (
                            "You"
                          ) : (
                            <>
                              <Bot className="w-3 h-3" /> Bot
                            </>
                          )}
                        </p>
                      )}
                      <p>{m.text}</p>

                      {m.badge && (
                        <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg">
                          {m.badge.type === "order" ? (
                            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Calendar className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {m.badge.type === "order" ? "Order" : "Booking"} {m.badge.id}
                            {m.badge.type === "order"
                              ? ` · ₹${m.badge.amount}`
                              : m.badge.dateTime
                              ? ` · ${formatDateTime(m.badge.dateTime)}`
                              : ""}
                          </span>
                        </div>
                      )}

                      <p
                        className={`text-[10px] text-right mt-1 ${
                          isOwner ? "text-emerald-100" : "text-slate-500"
                        }`}
                      >
                        {m.time}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {/* Reply error banner (e.g. Meta token expired / 24h window) */}
            {replyError && (
              <div className="px-4 py-2 bg-rose-50 border-t border-rose-200 flex items-center justify-between gap-2 text-xs text-rose-700">
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {replyError}
                </span>
                <button
                  type="button"
                  onClick={() => setReplyError("")}
                  className="font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Reply box */}
            <form
              onSubmit={sendReply}
              className="p-3 border-t border-slate-200 bg-white flex items-center gap-2.5"
            >
              <input
                type="text"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder={
                  activeConvo.channel === "whatsapp"
                    ? "Reply on WhatsApp (auto-pauses bot)..."
                    : "Type a reply as the owner (auto-pauses bot)..."
                }
                className="flex-1 bg-slate-100 rounded-full px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={sending || !reply.trim()}
                className="p-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-full transition"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}