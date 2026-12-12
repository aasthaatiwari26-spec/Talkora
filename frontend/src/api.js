const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";
const TOKEN_KEY = "talkora_auth_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

async function request(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "API request failed");
  }
  return res.json();
}

export const api = {
  // Auth
  signup: (data) =>
    request("/auth/signup", { method: "POST", body: JSON.stringify(data) }),
  login: (data) =>
    request("/auth/login", { method: "POST", body: JSON.stringify(data) }),
  getMe: () => request("/auth/me"),
  logout: () => request("/auth/logout", { method: "POST" }),

  // Business Profile & Global Bot
  getBusiness: () => request("/business"),
  updateBusiness: (data) =>
    request("/business", { method: "PUT", body: JSON.stringify(data) }),
  toggleGlobalBot: (enabled) =>
    request("/business/bot", { method: "PATCH", body: JSON.stringify({ enabled }) }),

  // Catalog
  getCatalog: () => request("/catalog"),
  addCatalogItem: (item) =>
    request("/catalog", { method: "POST", body: JSON.stringify(item) }),
  updateCatalogItem: (id, data) =>
    request(`/catalog/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteCatalogItem: (id) =>
    request(`/catalog/${id}`, { method: "DELETE" }),

  // FAQs
  getFaqs: () => request("/faqs"),
  addFaq: (faq) =>
    request("/faqs", { method: "POST", body: JSON.stringify(faq) }),
  deleteFaq: (id) => request(`/faqs/${id}`, { method: "DELETE" }),

  // Orders
  getOrders: () => request("/orders"),
  createOrder: (order) =>
    request("/orders", { method: "POST", body: JSON.stringify(order) }),
  updateOrderStatus: (id, status) =>
    request(`/orders/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
  deleteOrder: (id) => request(`/orders/${id}`, { method: "DELETE" }),

  // Bookings
  getBookings: () => request("/bookings"),
  createBooking: (booking) =>
    request("/bookings", { method: "POST", body: JSON.stringify(booking) }),
  updateBookingStatus: (id, status) =>
    request(`/bookings/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
  deleteBooking: (id) => request(`/bookings/${id}`, { method: "DELETE" }),

  // Inbox / Conversations
  getConversations: () => request("/conversations"),
  getConversationMessages: (id) => request(`/conversations/${id}/messages`),
  replyToConversation: (id, text) =>
    request(`/conversations/${id}/reply`, {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
  toggleConversationBot: (id, paused) =>
    request(`/conversations/${id}/bot`, {
      method: "PATCH",
      body: JSON.stringify({ paused }),
    }),
  deleteConversation: (id) => request(`/conversations/${id}`, { method: "DELETE" }),

  // WhatsApp Cloud API
  getWhatsappStatus: () => request("/whatsapp/status"),
  connectWhatsapp: (phoneNumberId, accessToken) =>
    request("/whatsapp/connect", {
      method: "PUT",
      body: JSON.stringify({ phoneNumberId, accessToken }),
    }),
  disconnectWhatsapp: () =>
    request("/whatsapp/connect", { method: "DELETE" }),

  // Gemini AI Chat
  sendChat: (message, customerName = "Guest Customer") =>
    request("/chat", {
      method: "POST",
      body: JSON.stringify({ message, customerName }),
    }),
};