import { useState } from "react";
import {
  Plus,
  Trash2,
  Package,
  HelpCircle,
  Search,
  ChevronDown,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { api } from "../api";

// One-tap ideas so the owner doesn't have to think of questions from scratch
const FAQ_SUGGESTIONS = [
  "Do you accept UPI?",
  "Do you offer home delivery?",
  "What are your working hours?",
  "Where are you located?",
  "What is your return / refund policy?",
];

const smallInput =
  "w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";

export default function CatalogManager({ catalog, setCatalog, faqs, setFaqs }) {
  const [itemName, setItemName] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemNote, setItemNote] = useState("");
  const [search, setSearch] = useState("");

  // Editing one item at a time
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({ name: "", price: "", note: "" });

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");

  const addItem = async (e) => {
    e.preventDefault();
    if (!itemName.trim() || !itemPrice.trim()) return;

    try {
      const savedItem = await api.addCatalogItem({
        name: itemName.trim(),
        price: Number(itemPrice),
        note: itemNote.trim(),
      });
      setCatalog((prev) => [...prev, savedItem]);
      setItemName("");
      setItemPrice("");
      setItemNote("");
    } catch (err) {
      alert("Could not add item: " + err.message);
    }
  };

  const deleteItem = async (id) => {
    try {
      await api.deleteCatalogItem(id);
      setCatalog((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      alert("Could not delete item: " + err.message);
    }
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditDraft({
      name: item.name,
      price: String(item.price),
      note: item.note || "",
    });
  };

  const saveEdit = async (id) => {
    if (!editDraft.name.trim() || editDraft.price === "") return;
    try {
      const updated = await api.updateCatalogItem(id, {
        name: editDraft.name.trim(),
        price: Number(editDraft.price),
        note: editDraft.note.trim(),
      });
      setCatalog((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...updated } : item))
      );
      setEditingId(null);
    } catch (err) {
      alert("Could not update item: " + err.message);
    }
  };

  // Stock toggle: updates the screen instantly, and goes back if the server fails
  const toggleStock = async (item) => {
    const newValue = item.inStock === false; // out of stock -> in stock, and vice versa
    setCatalog((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, inStock: newValue } : i))
    );
    try {
      await api.updateCatalogItem(item.id, { inStock: newValue });
    } catch (err) {
      setCatalog((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, inStock: !newValue } : i))
      );
      alert("Could not update stock: " + err.message);
    }
  };

  const addFaq = async (e) => {
    e.preventDefault();
    if (!question.trim() || !answer.trim()) return;

    try {
      const savedFaq = await api.addFaq({
        question: question.trim(),
        answer: answer.trim(),
      });
      setFaqs((prev) => [...prev, savedFaq]);
      setQuestion("");
      setAnswer("");
    } catch (err) {
      alert("Could not add FAQ: " + err.message);
    }
  };

  const deleteFaq = async (id) => {
    try {
      await api.deleteFaq(id);
      setFaqs((prev) => prev.filter((faq) => faq.id !== id));
    } catch (err) {
      alert("Could not delete FAQ: " + err.message);
    }
  };

  const visibleItems = catalog.filter((item) =>
    item.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const outOfStockCount = catalog.filter((i) => i.inStock === false).length;

  // Hide suggestions that are already added as FAQs
  const unusedSuggestions = FAQ_SUGGESTIONS.filter(
    (s) => !faqs.some((f) => f.question.toLowerCase() === s.toLowerCase())
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Products / Services Section */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="font-semibold text-slate-800">Products & Services</h3>
              <p className="text-xs text-slate-500">
                The bot shares these items and won't take orders for out-of-stock ones.
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="text-xs bg-emerald-50 text-emerald-700 font-semibold px-2.5 py-1 rounded-full">
              {catalog.length} items
            </span>
            {outOfStockCount > 0 && (
              <span className="text-[11px] bg-rose-50 text-rose-600 font-semibold px-2.5 py-0.5 rounded-full">
                {outOfStockCount} out of stock
              </span>
            )}
          </div>
        </div>

        <form onSubmit={addItem} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Item / Service name"
              className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <input
              type="number"
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
              placeholder="Price (₹)"
              className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={itemNote}
              onChange={(e) => setItemNote(e.target.value)}
              placeholder="Short detail (e.g. per kg, 30 mins, warranty)"
              className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium flex items-center gap-1 transition"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>
        </form>

        {catalog.length > 4 && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items..."
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        )}

        {catalog.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8 border border-dashed border-slate-200 rounded-lg">
            No items yet. Add your first product or service above.
          </p>
        ) : visibleItems.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-6">
            No items match "{search}".
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {visibleItems.map((item) => {
              const outOfStock = item.inStock === false;
              const isEditing = editingId === item.id;

              return (
                <div
                  key={item.id}
                  className={`relative p-4 rounded-xl border transition ${
                    outOfStock
                      ? "bg-slate-50 border-slate-200"
                      : "bg-gradient-to-br from-slate-50 to-white border-slate-200 hover:shadow-md hover:-translate-y-0.5"
                  }`}
                >
                  {isEditing ? (
                    /* ----- Edit mode ----- */
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editDraft.name}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, name: e.target.value })
                        }
                        placeholder="Name"
                        className={smallInput}
                      />
                      <input
                        type="number"
                        value={editDraft.price}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, price: e.target.value })
                        }
                        placeholder="Price (₹)"
                        className={smallInput}
                      />
                      <input
                        type="text"
                        value={editDraft.note}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, note: e.target.value })
                        }
                        placeholder="Short detail"
                        className={smallInput}
                      />
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => saveEdit(item.id)}
                          className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium transition"
                        >
                          <Check className="w-3.5 h-3.5" /> Save
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-medium transition"
                        >
                          <X className="w-3.5 h-3.5" /> Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* ----- Normal card ----- */
                    <>
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                        <button
                          onClick={() => startEdit(item)}
                          title="Edit item"
                          className="text-slate-300 hover:text-emerald-600 transition"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => deleteItem(item.id)}
                          title="Delete item"
                          className="text-slate-300 hover:text-red-500 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div
                        className={`w-9 h-9 rounded-lg text-white font-bold flex items-center justify-center mb-3 ${
                          outOfStock
                            ? "bg-slate-300"
                            : "bg-gradient-to-br from-emerald-500 to-teal-600"
                        }`}
                      >
                        {item.name.charAt(0).toUpperCase()}
                      </div>
                      <p
                        className={`text-sm font-semibold pr-12 ${
                          outOfStock ? "text-slate-400" : "text-slate-800"
                        }`}
                      >
                        {item.name}
                      </p>
                      {item.note && (
                        <p className="text-xs text-slate-500 mt-0.5">{item.note}</p>
                      )}

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <p
                          className={`text-sm font-bold px-2.5 py-0.5 rounded-full ${
                            outOfStock
                              ? "text-slate-400 bg-slate-100 line-through"
                              : "text-emerald-700 bg-emerald-50"
                          }`}
                        >
                          ₹{item.price}
                        </p>
                        <button
                          onClick={() => toggleStock(item)}
                          title="Click to change stock status"
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full transition ${
                            outOfStock
                              ? "bg-rose-100 text-rose-700 hover:bg-rose-200"
                              : "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                          }`}
                        >
                          {outOfStock ? "Out of stock" : "In stock"}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* FAQs Section */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="font-semibold text-slate-800">Custom FAQs</h3>
              <p className="text-xs text-slate-500">
                Teach the assistant common customer questions.
              </p>
            </div>
          </div>
          <span className="text-xs bg-emerald-50 text-emerald-700 font-semibold px-2.5 py-1 rounded-full">
            {faqs.length} FAQs
          </span>
        </div>

        <form onSubmit={addFaq} className="space-y-3">
          {unusedSuggestions.length > 0 && !question && (
            <div className="flex flex-wrap gap-2">
              {unusedSuggestions.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setQuestion(s)}
                  className="text-xs bg-slate-50 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 px-3 py-1.5 rounded-full transition"
                >
                  + {s}
                </button>
              ))}
            </div>
          )}
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Customer question (e.g. Do you accept UPI?)"
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Bot reply for this question"
              className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium flex items-center gap-1 transition"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>
        </form>

        {faqs.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8 border border-dashed border-slate-200 rounded-lg">
            No FAQs yet. Tap a suggestion above or type your own question.
          </p>
        ) : (
          <div className="space-y-2">
            {faqs.map((faq) => (
              <details
                key={faq.id}
                className="group bg-slate-50 rounded-lg border border-slate-100"
              >
                <summary className="flex items-center justify-between gap-3 p-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="text-sm font-medium text-slate-800">
                    {faq.question}
                  </span>
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 transition group-open:rotate-180" />
                </summary>
                <div className="px-3 pb-3 flex items-start justify-between gap-3">
                  <p className="text-xs text-slate-600">{faq.answer}</p>
                  <button
                    onClick={() => deleteFaq(faq.id)}
                    title="Delete FAQ"
                    className="text-slate-400 hover:text-red-500 transition shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </details>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}