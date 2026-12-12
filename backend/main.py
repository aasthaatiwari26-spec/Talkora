import hashlib
import hmac
import json
import os
import re
import secrets
import time
import uuid
from datetime import datetime, timedelta
from typing import Optional
from urllib.parse import quote
from dotenv import load_dotenv
import httpx
from fastapi import FastAPI, HTTPException, Header, Depends, BackgroundTasks, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from google import genai

from database import (
    client,
    users_collection,
    business_collection,
    catalog_collection,
    faqs_collection,
    orders_collection,
    bookings_collection,
    conversations_collection,
    messages_collection,
    whatsapp_collection,
)
from models import (
    SignupRequest,
    LoginRequest,
    BusinessProfile,
    CatalogItemCreate,
    CatalogItemUpdate,
    FAQCreate,
    OrderCreate,
    StatusUpdate,
    BookingCreate,
    ChatRequest,
    ReplyRequest,
    BotStatusUpdate,
    PauseUpdate,
    WhatsAppConnect,
)

load_dotenv()

app = FastAPI(title="Talkora API", version="2.7.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

DEFAULT_AFTER_HOURS_MSG = (
    "Hi! We're currently closed. We'll be back during our working hours. "
    "Please leave a message and we'll get back to you soon!"
)

BOOKING_SLOT_MINUTES = 30


# -------------------- AUTH HELPERS --------------------
def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt = salt or secrets.token_hex(16)
    pwd_hash = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000
    ).hex()
    return f"{salt}${pwd_hash}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, stored_hash = stored.split("$", 1)
        check_hash = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000
        ).hex()
        return hmac.compare_digest(check_hash, stored_hash)
    except Exception:
        return False


def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Please login to continue")
    token = authorization.split(" ", 1)[1].strip()
    user = users_collection.find_one({"token": token}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Session expired. Please login again")
    return user


def default_business_for(owner_id: str, name: str = "My Small Business", category: str = "Retail & Services"):
    return {
        "ownerId": owner_id,
        "name": name,
        "category": category,
        "timings": "10:00 AM - 8:00 PM (Daily)",
        "location": "Pune, India",
        "welcomeMessage": f"Hello! Welcome to {name}. How can I help you today?",
        "botEnabled": True,
        "afterHoursEnabled": False,
        "openTime": "10:00",
        "closeTime": "20:00",
        "closedDays": [],
        "afterHoursMessage": DEFAULT_AFTER_HOURS_MSG,
        "upiId": "",
        "paymentLink": "",
    }


# -------------------- PAYMENT HELPER --------------------
def _build_payment_info(business: dict, order: Optional[dict]) -> Optional[dict]:
    if not order:
        return None
    upi_id = (business.get("upiId") or "").strip()
    payment_link = (business.get("paymentLink") or "").strip()
    if not upi_id and not payment_link:
        return None

    amount = float(order.get("amount") or 0)
    biz_name = (business.get("name") or "Talkora").strip()
    order_id = order.get("id", "")
    upi_uri = ""
    if upi_id:
        params = f"pa={quote(upi_id)}&pn={quote(biz_name)}&cu=INR&tn={quote(f'Order {order_id}')}"
        if amount > 0:
            params += f"&am={amount:.2f}"
        upi_uri = f"upi://pay?{params}"

    return {
        "upiId": upi_id,
        "upiUri": upi_uri,
        "paymentLink": payment_link,
        "amount": amount,
    }


# -------------------- BOOKING SLOT HELPERS --------------------
def _parse_booking_dt(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    text = str(value).strip()
    try:
        return datetime.fromisoformat(text[:16])
    except Exception:
        return None


def _format_slot_label(value: Optional[str]) -> str:
    dt = _parse_booking_dt(value)
    if not dt:
        return str(value or "that time")
    return dt.strftime("%d %b, %I:%M %p").lstrip("0")


def _find_conflicting_booking(
    owner_id: str, date_time: Optional[str], exclude_id: Optional[str] = None
) -> Optional[dict]:
    target_dt = _parse_booking_dt(date_time)
    if not target_dt:
        return None

    active_bookings = bookings_collection.find(
        {"ownerId": owner_id, "status": {"$ne": "Cancelled"}},
        {"_id": 0, "ownerId": 0},
    )
    for b in active_bookings:
        if exclude_id and str(b.get("id")) == str(exclude_id):
            continue
        existing_dt = _parse_booking_dt(b.get("dateTime"))
        if not existing_dt:
            continue
        diff_minutes = abs((target_dt - existing_dt).total_seconds()) / 60.0
        if diff_minutes < BOOKING_SLOT_MINUTES:
            return b
    return None


@app.get("/")
def root():
    return {"message": "Talkora Backend API is running"}


@app.get("/api/health")
def health_check():
    try:
        client.admin.command("ping")
        return {"status": "online", "database": "connected"}
    except Exception as e:
        return {"status": "online", "database": "error", "details": str(e)}


# -------------------- AUTH ENDPOINTS --------------------
@app.post("/api/auth/signup")
def signup(payload: SignupRequest):
    email = payload.email.strip().lower()
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Please enter a valid email")
    if len(payload.password) < 4:
        raise HTTPException(status_code=400, detail="Password must be at least 4 characters")

    if users_collection.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="An account with this email already exists")

    user_id = uuid.uuid4().hex[:12]
    token = secrets.token_hex(32)
    biz_name = payload.businessName.strip() or "My Small Business"
    biz_cat = (payload.category or "Retail & Services").strip()

    user_doc = {
        "id": user_id,
        "ownerName": payload.ownerName.strip() or "Owner",
        "email": email,
        "passwordHash": hash_password(payload.password),
        "token": token,
        "createdAt": datetime.now().isoformat(),
    }
    users_collection.insert_one(user_doc.copy())

    biz_doc = default_business_for(user_id, biz_name, biz_cat)
    business_collection.insert_one(biz_doc.copy())

    return {
        "token": token,
        "user": {
            "id": user_id,
            "ownerName": user_doc["ownerName"],
            "email": email,
        },
    }


@app.post("/api/auth/login")
def login(payload: LoginRequest):
    email = payload.email.strip().lower()
    user = users_collection.find_one({"email": email})
    if not user or not verify_password(payload.password, user.get("passwordHash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = secrets.token_hex(32)
    users_collection.update_one({"id": user["id"]}, {"$set": {"token": token}})

    return {
        "token": token,
        "user": {
            "id": user["id"],
            "ownerName": user.get("ownerName", "Owner"),
            "email": user["email"],
        },
    }


@app.get("/api/auth/me")
def get_me(user=Depends(get_current_user)):
    return {
        "id": user["id"],
        "ownerName": user.get("ownerName", "Owner"),
        "email": user["email"],
    }


@app.post("/api/auth/logout")
def logout(user=Depends(get_current_user)):
    users_collection.update_one({"id": user["id"]}, {"$unset": {"token": ""}})
    return {"loggedOut": True}


# -------------------- BUSINESS PROFILE --------------------
@app.get("/api/business")
def get_business(user=Depends(get_current_user)):
    owner_id = user["id"]
    doc = business_collection.find_one({"ownerId": owner_id}, {"_id": 0, "ownerId": 0})
    if not doc:
        new_biz = default_business_for(owner_id)
        business_collection.insert_one(new_biz.copy())
        return {k: v for k, v in new_biz.items() if k != "ownerId"}
    doc.setdefault("botEnabled", True)
    doc.setdefault("afterHoursEnabled", False)
    doc.setdefault("openTime", "10:00")
    doc.setdefault("closeTime", "20:00")
    doc.setdefault("closedDays", [])
    doc.setdefault("afterHoursMessage", DEFAULT_AFTER_HOURS_MSG)
    doc.setdefault("upiId", "")
    doc.setdefault("paymentLink", "")
    return doc


@app.put("/api/business")
def update_business(profile: BusinessProfile, user=Depends(get_current_user)):
    owner_id = user["id"]
    data = profile.model_dump()
    data["upiId"] = (data.get("upiId") or "").strip()
    data["paymentLink"] = (data.get("paymentLink") or "").strip()
    business_collection.update_one(
        {"ownerId": owner_id},
        {"$set": {**data, "ownerId": owner_id}},
        upsert=True,
    )
    doc = business_collection.find_one({"ownerId": owner_id}, {"_id": 0, "ownerId": 0})
    if doc:
        doc.setdefault("botEnabled", True)
        return doc
    return {**data, "botEnabled": True}


@app.patch("/api/business/bot")
def toggle_global_bot(payload: BotStatusUpdate, user=Depends(get_current_user)):
    owner_id = user["id"]
    business_collection.update_one(
        {"ownerId": owner_id},
        {"$set": {"botEnabled": payload.enabled}},
        upsert=True,
    )
    return {"botEnabled": payload.enabled}


# -------------------- CATALOG --------------------
@app.get("/api/catalog")
def get_catalog(user=Depends(get_current_user)):
    items = list(catalog_collection.find({"ownerId": user["id"]}, {"_id": 0, "ownerId": 0}))
    for item in items:
        item.setdefault("inStock", True)
    return items


@app.post("/api/catalog")
def add_catalog_item(item: CatalogItemCreate, user=Depends(get_current_user)):
    new_item = {
        "id": uuid.uuid4().hex[:8],
        "ownerId": user["id"],
        **item.model_dump(),
    }
    catalog_collection.insert_one(new_item.copy())
    return {k: v for k, v in new_item.items() if k != "ownerId"}


@app.patch("/api/catalog/{item_id}")
def update_catalog_item(item_id: str, payload: CatalogItemUpdate, user=Depends(get_current_user)):
    changes = payload.model_dump(exclude_none=True)
    if not changes:
        raise HTTPException(status_code=400, detail="Nothing to update")

    if "name" in changes:
        changes["name"] = changes["name"].strip()
        if not changes["name"]:
            raise HTTPException(status_code=400, detail="Item name cannot be empty")
    if "price" in changes and changes["price"] < 0:
        raise HTTPException(status_code=400, detail="Price cannot be negative")
    if "note" in changes:
        changes["note"] = changes["note"].strip()

    result = catalog_collection.update_one(
        {"id": item_id, "ownerId": user["id"]},
        {"$set": changes},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Catalog item not found")

    updated = catalog_collection.find_one({"id": item_id, "ownerId": user["id"]}, {"_id": 0, "ownerId": 0})
    updated.setdefault("inStock", True)
    return updated


@app.delete("/api/catalog/{item_id}")
def delete_catalog_item(item_id: str, user=Depends(get_current_user)):
    result = catalog_collection.delete_one({"id": item_id, "ownerId": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Catalog item not found")
    return {"deleted": True, "id": item_id}


# -------------------- FAQS --------------------
@app.get("/api/faqs")
def get_faqs(user=Depends(get_current_user)):
    return list(faqs_collection.find({"ownerId": user["id"]}, {"_id": 0, "ownerId": 0}))


@app.post("/api/faqs")
def add_faq(faq: FAQCreate, user=Depends(get_current_user)):
    new_faq = {
        "id": uuid.uuid4().hex[:8],
        "ownerId": user["id"],
        **faq.model_dump(),
    }
    faqs_collection.insert_one(new_faq.copy())
    return {k: v for k, v in new_faq.items() if k != "ownerId"}


@app.delete("/api/faqs/{faq_id}")
def delete_faq(faq_id: str, user=Depends(get_current_user)):
    result = faqs_collection.delete_one({"id": faq_id, "ownerId": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="FAQ not found")
    return {"deleted": True, "id": faq_id}


# -------------------- ORDERS --------------------
@app.get("/api/orders")
def get_orders(user=Depends(get_current_user)):
    return list(
        orders_collection.find({"ownerId": user["id"]}, {"_id": 0, "ownerId": 0}).sort(
            "createdTimestamp", -1
        )
    )


@app.post("/api/orders")
def create_order(order: OrderCreate, user=Depends(get_current_user)):
    owner_id = user["id"]
    count = orders_collection.count_documents({"ownerId": owner_id}) + 1
    new_order = {
        "id": f"ORD-{count:03d}-{uuid.uuid4().hex[:3].upper()}",
        "ownerId": owner_id,
        **order.model_dump(),
        "status": "Pending",
        "createdAt": datetime.now().strftime("%I:%M %p"),
        "createdTimestamp": datetime.now().timestamp(),
    }
    orders_collection.insert_one(new_order.copy())
    return {k: v for k, v in new_order.items() if k != "ownerId"}


@app.patch("/api/orders/{order_id}")
def update_order_status(order_id: str, payload: StatusUpdate, user=Depends(get_current_user)):
    result = orders_collection.update_one(
        {"id": order_id, "ownerId": user["id"]},
        {"$set": {"status": payload.status}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"id": order_id, "status": payload.status}


@app.delete("/api/orders/{order_id}")
def delete_order(order_id: str, user=Depends(get_current_user)):
    result = orders_collection.delete_one({"id": order_id, "ownerId": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"deleted": True, "id": order_id}


# -------------------- BOOKINGS --------------------
@app.get("/api/bookings")
def get_bookings(user=Depends(get_current_user)):
    return list(
        bookings_collection.find({"ownerId": user["id"]}, {"_id": 0, "ownerId": 0}).sort(
            "createdTimestamp", -1
        )
    )


@app.post("/api/bookings")
def create_booking(booking: BookingCreate, user=Depends(get_current_user)):
    owner_id = user["id"]

    conflict = _find_conflicting_booking(owner_id, booking.dateTime)
    if conflict:
        slot_label = _format_slot_label(conflict.get("dateTime"))
        raise HTTPException(
            status_code=409,
            detail=f"This time slot is already booked ({slot_label} for {conflict.get('customerName', 'another customer')}). Please choose another time.",
        )

    count = bookings_collection.count_documents({"ownerId": owner_id}) + 1
    new_booking = {
        "id": f"BKG-{count:03d}-{uuid.uuid4().hex[:3].upper()}",
        "ownerId": owner_id,
        **booking.model_dump(),
        "status": "Pending",
        "createdTimestamp": datetime.now().timestamp(),
    }
    bookings_collection.insert_one(new_booking.copy())
    return {k: v for k, v in new_booking.items() if k != "ownerId"}


@app.patch("/api/bookings/{booking_id}")
def update_booking_status(booking_id: str, payload: StatusUpdate, user=Depends(get_current_user)):
    owner_id = user["id"]
    existing = bookings_collection.find_one({"id": booking_id, "ownerId": owner_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Booking not found")

    if existing.get("status") == "Cancelled" and payload.status != "Cancelled":
        conflict = _find_conflicting_booking(owner_id, existing.get("dateTime"), exclude_id=booking_id)
        if conflict:
            slot_label = _format_slot_label(conflict.get("dateTime"))
            raise HTTPException(
                status_code=409,
                detail=f"Cannot restore this booking — {slot_label} is already taken by {conflict.get('customerName', 'another customer')}.",
            )

    bookings_collection.update_one(
        {"id": booking_id, "ownerId": owner_id},
        {"$set": {"status": payload.status}},
    )
    return {"id": booking_id, "status": payload.status}


@app.delete("/api/bookings/{booking_id}")
def delete_booking(booking_id: str, user=Depends(get_current_user)):
    result = bookings_collection.delete_one({"id": booking_id, "ownerId": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Booking not found")
    return {"deleted": True, "id": booking_id}


# -------------------- INBOX: CONVERSATION HELPERS --------------------
def _get_or_create_conversation(owner_id, customer_name, channel="simulator", phone=None):
    name = (customer_name or "Guest Customer").strip() or "Guest Customer"
    convo = conversations_collection.find_one(
        {"ownerId": owner_id, "customerName": name, "channel": channel}
    )
    if convo:
        return convo

    now_ts = datetime.now().timestamp()
    convo = {
        "id": "CNV-" + uuid.uuid4().hex[:8],
        "ownerId": owner_id,
        "customerName": name,
        "customerPhone": phone or "Via Chat",
        "channel": channel,
        "lastMessage": "",
        "lastMessageAt": now_ts,
        "unreadCount": 0,
        "botPaused": False,
        "createdTimestamp": now_ts,
    }
    conversations_collection.insert_one(convo.copy())
    return convo


def _save_message(owner_id, conversation_id, sender, text, badge=None, extra=None):
    now = datetime.now()
    msg = {
        "id": uuid.uuid4().hex[:10],
        "ownerId": owner_id,
        "conversationId": conversation_id,
        "sender": sender,
        "text": text,
        "badge": badge,
        "time": now.strftime("%I:%M %p"),
        "timestamp": now.timestamp(),
    }
    if extra:
        msg.update(extra)
    messages_collection.insert_one(msg.copy())

    update = {"$set": {"lastMessage": (text or "")[:80], "lastMessageAt": now.timestamp()}}
    if sender == "customer":
        update["$inc"] = {"unreadCount": 1}
    conversations_collection.update_one(
        {"id": conversation_id, "ownerId": owner_id}, update
    )
    return {k: v for k, v in msg.items() if k != "ownerId"}


def _badge_from_result(result):
    order = result.get("createdOrder")
    booking = result.get("createdBooking")
    if order:
        return {
            "type": "order",
            "id": order["id"],
            "title": order.get("itemDetails"),
            "name": order.get("customerName"),
            "amount": order.get("amount"),
            "payment": result.get("payment"),
        }
    if booking:
        return {
            "type": "booking",
            "id": booking["id"],
            "title": booking.get("service"),
            "name": booking.get("customerName"),
            "dateTime": booking.get("dateTime"),
        }
    return None


# -------------------- INBOX: ENDPOINTS --------------------
@app.get("/api/conversations")
def get_conversations(user=Depends(get_current_user)):
    return list(
        conversations_collection.find(
            {"ownerId": user["id"]}, {"_id": 0, "ownerId": 0}
        ).sort("lastMessageAt", -1)
    )


@app.get("/api/conversations/{conversation_id}/messages")
def get_conversation_messages(conversation_id: str, user=Depends(get_current_user)):
    owner_id = user["id"]
    convo = conversations_collection.find_one({"id": conversation_id, "ownerId": owner_id})
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation not found")

    conversations_collection.update_one(
        {"id": conversation_id, "ownerId": owner_id}, {"$set": {"unreadCount": 0}}
    )
    return list(
        messages_collection.find(
            {"conversationId": conversation_id, "ownerId": owner_id},
            {"_id": 0, "ownerId": 0},
        ).sort("timestamp", 1)
    )


@app.post("/api/conversations/{conversation_id}/reply")
def reply_to_conversation(conversation_id: str, payload: ReplyRequest, user=Depends(get_current_user)):
    owner_id = user["id"]
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Reply cannot be empty")

    convo = conversations_collection.find_one({"id": conversation_id, "ownerId": owner_id})
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation not found")

    # WhatsApp chats: send the owner's reply to the customer's real WhatsApp first
    if convo.get("channel") == "whatsapp":
        conn = whatsapp_collection.find_one({"ownerId": owner_id})
        if not conn:
            raise HTTPException(status_code=400, detail="WhatsApp is not connected")
        try:
            _send_whatsapp_text(conn["phoneNumberId"], conn["accessToken"], convo["customerPhone"], text)
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"WhatsApp could not send this message: {e}")

    conversations_collection.update_one(
        {"id": conversation_id, "ownerId": owner_id},
        {"$set": {"botPaused": True}},
    )
    return _save_message(owner_id, conversation_id, "owner", text)


@app.patch("/api/conversations/{conversation_id}/bot")
def toggle_conversation_bot(conversation_id: str, payload: PauseUpdate, user=Depends(get_current_user)):
    owner_id = user["id"]
    result = conversations_collection.update_one(
        {"id": conversation_id, "ownerId": owner_id},
        {"$set": {"botPaused": payload.paused}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"id": conversation_id, "botPaused": payload.paused}


@app.delete("/api/conversations/{conversation_id}")
def delete_conversation(conversation_id: str, user=Depends(get_current_user)):
    owner_id = user["id"]
    result = conversations_collection.delete_one({"id": conversation_id, "ownerId": owner_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found")
    messages_collection.delete_many({"conversationId": conversation_id, "ownerId": owner_id})
    return {"deleted": True, "id": conversation_id}


# -------------------- AI CHAT (GEMINI + AUTO ORDER/BOOKING) --------------------
def _save_order_to_db(owner_id, customer_name, customer_phone, item_details, amount):
    count = orders_collection.count_documents({"ownerId": owner_id}) + 1
    new_order = {
        "id": f"ORD-{count:03d}-{uuid.uuid4().hex[:3].upper()}",
        "ownerId": owner_id,
        "customerName": customer_name or "WhatsApp Customer",
        "customerPhone": customer_phone or "Via Chat",
        "itemDetails": item_details or "Custom Order",
        "amount": float(amount or 0),
        "status": "Pending",
        "createdAt": datetime.now().strftime("%I:%M %p"),
        "createdTimestamp": datetime.now().timestamp(),
    }
    orders_collection.insert_one(new_order.copy())
    return {k: v for k, v in new_order.items() if k != "ownerId"}


def _default_booking_dt() -> str:
    return (datetime.now() + timedelta(days=1)).replace(
        hour=17, minute=0, second=0, microsecond=0
    ).strftime("%Y-%m-%dT%H:%M")


def _save_booking_to_db(owner_id, customer_name, customer_phone, service, date_time):
    count = bookings_collection.count_documents({"ownerId": owner_id}) + 1
    new_booking = {
        "id": f"BKG-{count:03d}-{uuid.uuid4().hex[:3].upper()}",
        "ownerId": owner_id,
        "customerName": customer_name or "WhatsApp Customer",
        "customerPhone": customer_phone or "Via Chat",
        "service": service or "General Appointment",
        "dateTime": date_time or _default_booking_dt(),
        "status": "Pending",
        "createdTimestamp": datetime.now().timestamp(),
    }
    bookings_collection.insert_one(new_booking.copy())
    return {k: v for k, v in new_booking.items() if k != "ownerId"}


def _is_business_closed(business: dict) -> bool:
    if not business.get("afterHoursEnabled", False):
        return False

    now = datetime.now()
    today_day = now.strftime("%a")
    if today_day in (business.get("closedDays") or []):
        return True

    open_str = business.get("openTime", "10:00")
    close_str = business.get("closeTime", "20:00")
    now_str = now.strftime("%H:%M")

    if open_str <= close_str:
        return not (open_str <= now_str <= close_str)
    return close_str < now_str < open_str


def _generate_reply(owner_id: str, req: ChatRequest, customer_phone: Optional[str] = None):
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY missing in .env")

    business = business_collection.find_one({"ownerId": owner_id}, {"_id": 0, "ownerId": 0}) or default_business_for(owner_id)
    catalog = list(catalog_collection.find({"ownerId": owner_id}, {"_id": 0, "ownerId": 0}))
    faqs = list(faqs_collection.find({"ownerId": owner_id}, {"_id": 0, "ownerId": 0}))
    active_bookings = list(
        bookings_collection.find(
            {"ownerId": owner_id, "status": {"$ne": "Cancelled"}},
            {"_id": 0, "dateTime": 1, "service": 1},
        )
    )

    def _catalog_line(c):
        line = f"- {c['name']}: ₹{c['price']}" + (f" ({c['note']})" if c.get("note") else "")
        if c.get("inStock", True) is False:
            line += " [OUT OF STOCK]"
        return line

    catalog_text = "\n".join([_catalog_line(c) for c in catalog]) or "No items listed yet."
    out_of_stock_items = [c for c in catalog if c.get("inStock", True) is False]
    faqs_text = "\n".join([f"Q: {f['question']}\nA: {f['answer']}" for f in faqs]) or "No FAQs listed yet."

    booked_slots_lines = []
    for b in active_bookings:
        if b.get("dateTime"):
            booked_slots_lines.append(f"- {b['dateTime']} ({_format_slot_label(b['dateTime'])})")
    booked_slots_text = "\n".join(booked_slots_lines) or "No slots booked yet."

    upi_id = (business.get("upiId") or "").strip()
    payment_link = (business.get("paymentLink") or "").strip()
    payment_lines = []
    if upi_id:
        payment_lines.append(f"- UPI ID: {upi_id}")
    if payment_link:
        payment_lines.append(f"- Payment Link: {payment_link}")
    payment_text = "\n".join(payment_lines) or "- Online payment details not configured yet."

    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")

    prompt = f"""
You are Talkora, a friendly WhatsApp Business Assistant for "{business['name']}" ({business['category']}).
Current Date & Time: {now_str}

Business Details:
- Timings: {business['timings']}
- Location: {business['location']}
{payment_text}

Catalog / Services:
{catalog_text}

FAQs:
{faqs_text}

Already Booked Appointment Slots (DO NOT double-book within 30 minutes of these):
{booked_slots_text}

Customer ({req.customerName}) says: "{req.message}"

Instructions:
Return ONLY a valid JSON object with this exact schema:
{{
  "reply": "Short, warm WhatsApp reply (max 3-4 lines)",
  "action": "none" | "create_order" | "create_booking",
  "order": {{
    "customerName": "string",
    "customerPhone": "string",
    "itemDetails": "string",
    "amount": 0
  }},
  "booking": {{
    "customerName": "string",
    "customerPhone": "string",
    "service": "string",
    "dateTime": "YYYY-MM-DDTHH:MM"
  }}
}}

Rules:
- Reply in the same language the customer uses (English, Hinglish, Hindi, or Marathi).
- Items marked [OUT OF STOCK] cannot be ordered. If the customer asks for one, politely say it is currently unavailable, suggest an available alternative from the catalog, and set action="none".
- Never double-book an appointment slot. If the customer asks for a time that is already booked (or within 30 minutes of an already booked slot), politely say that slot is unavailable, suggest a nearby free time (e.g. 1 hour later), and set action="none".
- If the customer asks how to pay, share the UPI ID / Payment Link if available.
- Set action="create_order" ONLY if the customer clearly asks to order/buy a specific item (extract item, quantity, name if mentioned, and calculate amount using Catalog prices; if not in catalog use 0).
- Set action="create_booking" ONLY if the customer clearly asks to book an appointment/service with at least a service or time (convert relative dates like 'tomorrow 5 PM' into YYYY-MM-DDTHH:MM using Current Date & Time).
- Otherwise set action="none" and ask for missing details politely.
"""

    ai_client = genai.Client(
        api_key=api_key,
        http_options={"timeout": 20000},
    )

    for attempt in range(2):
        try:
            print(f"Calling Gemini API (try {attempt + 1})...")
            response = ai_client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
                config={"response_mime_type": "application/json"},
            )
            raw_text = response.text.strip()
            if raw_text.startswith("```"):
                raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text)
            parsed = json.loads(raw_text)

            reply_text = parsed.get("reply", "How can I help you today?")
            action = parsed.get("action", "none")

            created_order = None
            created_booking = None
            payment_info = None

            if action == "create_order" and parsed.get("order"):
                o = parsed["order"]
                ordered_text = (o.get("itemDetails") or req.message).lower()
                blocked = next(
                    (c for c in out_of_stock_items if c["name"].lower() in ordered_text),
                    None,
                )
                if blocked:
                    reply_text = f"Sorry, {blocked['name']} is currently out of stock. Please choose another item from our menu!"
                else:
                    created_order = _save_order_to_db(
                        owner_id,
                        o.get("customerName") or req.customerName,
                        customer_phone or o.get("customerPhone") or "Via Chat",
                        o.get("itemDetails") or req.message,
                        o.get("amount", 0),
                    )
                    payment_info = _build_payment_info(business, created_order)
            elif action == "create_booking" and parsed.get("booking"):
                b = parsed["booking"]
                requested_dt = b.get("dateTime") or _default_booking_dt()
                conflict = _find_conflicting_booking(owner_id, requested_dt)
                if conflict:
                    slot_label = _format_slot_label(requested_dt)
                    dt_obj = _parse_booking_dt(requested_dt)
                    alt_label = (
                        (dt_obj + timedelta(hours=1)).strftime("%I:%M %p").lstrip("0")
                        if dt_obj
                        else "another time"
                    )
                    reply_text = (
                        f"Sorry, the {slot_label} slot is already booked! "
                        f"Would you like to book at {alt_label} or another time?"
                    )
                else:
                    created_booking = _save_booking_to_db(
                        owner_id,
                        b.get("customerName") or req.customerName,
                        customer_phone or b.get("customerPhone") or "Via Chat",
                        b.get("service") or "Appointment",
                        requested_dt,
                    )

            return {
                "reply": reply_text,
                "createdOrder": created_order,
                "createdBooking": created_booking,
                "payment": payment_info,
            }
        except Exception as e:
            print(f"Attempt {attempt + 1} failed:", e)
            if "503" in str(e) and attempt == 0:
                time.sleep(2)
                continue

    # -------------------- SMART FALLBACK (WITH AUTO ORDER/BOOKING) --------------------
    msg = req.message.lower()

    ignored_words = {"tomorrow", "today", "tonight", "this", "next", "my", "an", "a", "the", "me", "us"}
    name_match = re.search(r"(?:for|name is|i am|i'm)\s+([a-zA-Z]+)", req.message, re.IGNORECASE)
    if name_match and name_match.group(1).lower() not in ignored_words:
        extracted_name = name_match.group(1).title()
    else:
        extracted_name = req.customerName

    # Payment query fallback
    if any(k in msg for k in ["upi", "pay", "payment", "qr", "gpay", "phonepe"]):
        if upi_id or payment_link:
            parts = ["You can pay online using:"]
            if upi_id:
                parts.append(f"• UPI ID: {upi_id}")
            if payment_link:
                parts.append(f"• Payment Link: {payment_link}")
            return {"reply": "\n".join(parts)}
        return {"reply": "We accept cash and UPI at the store. Online payment details will be shared shortly."}

    # Auto-Order Fallback
    if any(k in msg for k in ["order", "buy"]) and not any(
        k in msg for k in ["want to place an order", "how to order"]
    ):
        matched_item = next((c for c in catalog if c["name"].lower() in msg), None)

        if matched_item and matched_item.get("inStock", True) is False:
            return {
                "reply": f"Sorry, {matched_item['name']} is currently out of stock. Please choose another item from our menu!"
            }

        qty_match = re.search(r"\b(\d+)\b", msg)
        qty = int(qty_match.group(1)) if qty_match else 1

        item_name = matched_item["name"] if matched_item else req.message
        amount = (float(matched_item["price"]) * qty) if matched_item else 0
        details = f"{qty}x {item_name}" if matched_item else req.message

        created_order = _save_order_to_db(owner_id, extracted_name, customer_phone or "Via Chat", details, amount)
        payment_info = _build_payment_info(business, created_order)
        return {
            "reply": f"Order confirmed for {extracted_name}! We've logged {details} (ID: {created_order['id']}).",
            "createdOrder": created_order,
            "createdBooking": None,
            "payment": payment_info,
        }

    # Auto-Booking Fallback
    if any(k in msg for k in ["book", "appointment", "slot"]) and (
        "tomorrow" in msg or "today" in msg or "pm" in msg or "am" in msg or name_match
    ):
        matched_service = next((c["name"] for c in catalog if c["name"].lower() in msg), "Appointment")
        fallback_dt = _default_booking_dt()
        if _find_conflicting_booking(owner_id, fallback_dt):
            return {
                "reply": f"Sorry, {_format_slot_label(fallback_dt)} is already booked! Please reply with another preferred date and time.",
                "createdOrder": None,
                "createdBooking": None,
            }
        created_booking = _save_booking_to_db(owner_id, extracted_name, customer_phone or "Via Chat", matched_service, fallback_dt)
        return {
            "reply": f"Booking confirmed for {extracted_name}! Your {matched_service} slot (ID: {created_booking['id']}) has been scheduled.",
            "createdOrder": None,
            "createdBooking": created_booking,
        }

    for faq in faqs:
        words = [w for w in faq["question"].lower().split() if len(w) > 3]
        if any(w in msg for w in words):
            return {"reply": faq["answer"]}

    for item in catalog:
        if item["name"].lower() in msg:
            note = f" ({item['note']})" if item.get("note") else ""
            if item.get("inStock", True) is False:
                return {"reply": f"{item['name']} is ₹{item['price']}{note}, but it is currently out of stock."}
            return {"reply": f"{item['name']} is ₹{item['price']}{note}. Would you like to place an order for this?"}

    if any(k in msg for k in ["product", "price", "catalog", "menu", "service"]):
        if not catalog:
            return {"reply": f"No products/services added for {business['name']} yet. Please add items in Catalog & FAQs!"}
        return {"reply": f"Here is what {business['name']} offers:\n{catalog_text}\n\nTo order directly, just type: 'Order 1 {catalog[0]['name']}'"}

    if any(k in msg for k in ["order", "buy"]):
        return {"reply": "Sure! To place an order instantly, just reply with the item name and quantity (e.g., 'Order 1 Cake')."}

    if any(k in msg for k in ["book", "appointment", "slot"]):
        return {"reply": f"Happy to book a slot at {business['name']}! Reply with your preferred service and time (e.g., 'Book appointment tomorrow 5 PM')."}

    return {"reply": f"{business['name']} is open {business['timings']} at {business['location']}. How can I help you today?"}


def _handle_customer_message(owner_id: str, convo: dict, req: ChatRequest, customer_phone: Optional[str] = None):
    """Shared by the Chat Simulator and WhatsApp.
    The customer's message must already be saved. This runs the checks
    (global Bot OFF, owner takeover, after-hours) and then generates the reply."""

    # Check if global bot is OFF or owner took over this chat
    business = business_collection.find_one({"ownerId": owner_id}) or {}
    if business.get("botEnabled", True) is False:
        return {
            "reply": None,
            "botSkipped": True,
            "reason": "bot_off",
            "conversationId": convo["id"],
        }

    if convo.get("botPaused", False):
        return {
            "reply": None,
            "botSkipped": True,
            "reason": "paused",
            "conversationId": convo["id"],
        }

    # Check if business is currently closed (After-Hours Auto-Reply)
    if _is_business_closed(business):
        open_str = business.get("openTime", "10:00")
        try:
            open_label = datetime.strptime(open_str, "%H:%M").strftime("%I:%M %p").lstrip("0")
        except Exception:
            open_label = open_str

        auto_reply = (business.get("afterHoursMessage") or "").strip() or (
            f"Hi! We're currently closed. We'll open at {open_label}. Please leave a message and we'll get back to you soon!"
        )
        _save_message(owner_id, convo["id"], "bot", auto_reply)
        return {
            "reply": auto_reply,
            "botSkipped": False,
            "afterHours": True,
            "conversationId": convo["id"],
        }

    # Generate bot reply and save to Inbox
    result = _generate_reply(owner_id, req, customer_phone=customer_phone)
    _save_message(
        owner_id,
        convo["id"],
        "bot",
        result.get("reply", ""),
        _badge_from_result(result),
    )

    return {**result, "botSkipped": False, "conversationId": convo["id"]}


@app.post("/api/chat")
def ai_chat(req: ChatRequest, user=Depends(get_current_user)):
    owner_id = user["id"]

    # Save customer message to Inbox, then let the shared logic reply
    convo = _get_or_create_conversation(owner_id, req.customerName, "simulator")
    _save_message(owner_id, convo["id"], "customer", req.message)

    return _handle_customer_message(owner_id, convo, req)


# -------------------- WHATSAPP CLOUD API --------------------
def _wa_graph_url(path: str) -> str:
    # The version is shown in Meta's "API Setup" page. Change it in .env if needed.
    version = os.getenv("WHATSAPP_API_VERSION", "v21.0")
    return f"https://graph.facebook.com/{version}/{path}"


def _wa_error_message(resp) -> str:
    try:
        return resp.json().get("error", {}).get("message", resp.text)
    except Exception:
        return resp.text


def _send_whatsapp_text(phone_number_id: str, access_token: str, to: str, text: str):
    resp = httpx.post(
        _wa_graph_url(f"{phone_number_id}/messages"),
        headers={"Authorization": f"Bearer {access_token}"},
        json={
            "messaging_product": "whatsapp",
            "to": to,
            "type": "text",
            "text": {"body": text},
        },
        timeout=15,
    )
    if resp.status_code >= 400:
        raise RuntimeError(_wa_error_message(resp))


def _compose_whatsapp_text(result: dict) -> str:
    """WhatsApp has no payment card, so payment details are added to the text."""
    text = result.get("reply") or ""
    pay = result.get("payment")
    if pay and result.get("createdOrder"):
        extra = []
        if pay.get("upiId"):
            extra.append(f"UPI ID: {pay['upiId']}")
        if pay.get("paymentLink"):
            extra.append(f"Pay online: {pay['paymentLink']}")
        if extra:
            text += f"\n\nTo pay ₹{pay.get('amount', 0):g}:\n" + "\n".join(extra)
    return text


def _get_or_create_whatsapp_conversation(owner_id: str, wa_id: str, name: str):
    convo = conversations_collection.find_one(
        {"ownerId": owner_id, "channel": "whatsapp", "customerPhone": wa_id}
    )
    if convo:
        if name and convo.get("customerName") != name:
            conversations_collection.update_one(
                {"id": convo["id"], "ownerId": owner_id}, {"$set": {"customerName": name}}
            )
            convo["customerName"] = name
        return convo

    now_ts = datetime.now().timestamp()
    convo = {
        "id": "CNV-" + uuid.uuid4().hex[:8],
        "ownerId": owner_id,
        "customerName": name or wa_id,
        "customerPhone": wa_id,
        "channel": "whatsapp",
        "lastMessage": "",
        "lastMessageAt": now_ts,
        "unreadCount": 0,
        "botPaused": False,
        "createdTimestamp": now_ts,
    }
    conversations_collection.insert_one(convo.copy())
    return convo


@app.get("/api/whatsapp/status")
def whatsapp_status(user=Depends(get_current_user)):
    conn = whatsapp_collection.find_one({"ownerId": user["id"]}, {"_id": 0})
    if not conn:
        return {"connected": False}
    return {
        "connected": True,
        "phoneNumberId": conn.get("phoneNumberId"),
        "displayNumber": conn.get("displayNumber"),
        "verifiedName": conn.get("verifiedName"),
    }


@app.put("/api/whatsapp/connect")
def whatsapp_connect(payload: WhatsAppConnect, user=Depends(get_current_user)):
    owner_id = user["id"]
    phone_number_id = payload.phoneNumberId.strip()
    access_token = payload.accessToken.strip()
    if not phone_number_id or not access_token:
        raise HTTPException(status_code=400, detail="Phone Number ID and Access Token are required")

    if whatsapp_collection.find_one({"phoneNumberId": phone_number_id, "ownerId": {"$ne": owner_id}}):
        raise HTTPException(status_code=400, detail="This WhatsApp number is already connected to another account")

    # Check the details with Meta before saving them
    try:
        resp = httpx.get(
            _wa_graph_url(phone_number_id),
            params={"fields": "display_phone_number,verified_name"},
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=15,
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Could not reach Meta: {e}")
    if resp.status_code >= 400:
        raise HTTPException(status_code=400, detail=f"Meta rejected these details: {_wa_error_message(resp)}")

    info = resp.json()
    doc = {
        "ownerId": owner_id,
        "phoneNumberId": phone_number_id,
        "accessToken": access_token,
        "displayNumber": info.get("display_phone_number", ""),
        "verifiedName": info.get("verified_name", ""),
        "connectedAt": datetime.now().isoformat(),
    }
    whatsapp_collection.update_one({"ownerId": owner_id}, {"$set": doc}, upsert=True)
    return {
        "connected": True,
        "phoneNumberId": phone_number_id,
        "displayNumber": doc["displayNumber"],
        "verifiedName": doc["verifiedName"],
    }


@app.delete("/api/whatsapp/connect")
def whatsapp_disconnect(user=Depends(get_current_user)):
    whatsapp_collection.delete_one({"ownerId": user["id"]})
    return {"connected": False}


# Meta calls this once, when you click "Verify and save" in the webhook settings
@app.get("/api/webhook/whatsapp")
def verify_whatsapp_webhook(
    hub_mode: Optional[str] = Query(None, alias="hub.mode"),
    hub_verify_token: Optional[str] = Query(None, alias="hub.verify_token"),
    hub_challenge: Optional[str] = Query(None, alias="hub.challenge"),
):
    expected = os.getenv("WHATSAPP_VERIFY_TOKEN")
    if hub_mode == "subscribe" and expected and hmac.compare_digest(hub_verify_token or "", expected):
        return PlainTextResponse(hub_challenge or "")
    raise HTTPException(status_code=403, detail="Webhook verification failed")


def _handle_incoming_whatsapp_message(owner_id: str, conn: dict, message: dict, contacts: dict):
    wa_id = message.get("from")
    msg_id = message.get("id")
    if not wa_id or not msg_id:
        return

    # Meta sometimes sends the same message twice: ignore repeats
    if messages_collection.find_one({"ownerId": owner_id, "waMessageId": msg_id}):
        return

    name = contacts.get(wa_id) or wa_id
    msg_type = message.get("type")
    if msg_type == "text":
        text = (message.get("text", {}).get("body") or "").strip()
    else:
        text = f"[{msg_type or 'unknown'} message]"
    if not text:
        return

    convo = _get_or_create_whatsapp_conversation(owner_id, wa_id, name)
    _save_message(owner_id, convo["id"], "customer", text, extra={"waMessageId": msg_id})

    if msg_type != "text":
        business = business_collection.find_one({"ownerId": owner_id}) or {}
        if business.get("botEnabled", True) is not False and not convo.get("botPaused", False):
            canned = "Thanks! I can only read text messages for now. Please type your message."
            _save_message(owner_id, convo["id"], "bot", canned)
            try:
                _send_whatsapp_text(conn["phoneNumberId"], conn["accessToken"], wa_id, canned)
            except Exception as e:
                print("WhatsApp send failed:", e)
        return

    req = ChatRequest(message=text, customerName=name)
    try:
        result = _handle_customer_message(owner_id, convo, req, customer_phone=f"+{wa_id}")
    except Exception as e:
        print("Could not generate reply for WhatsApp message:", e)
        return

    if result.get("botSkipped") or not result.get("reply"):
        return

    try:
        _send_whatsapp_text(
            conn["phoneNumberId"], conn["accessToken"], wa_id, _compose_whatsapp_text(result)
        )
    except Exception as e:
        print("WhatsApp send failed:", e)


def _process_whatsapp_payload(payload: dict):
    try:
        for entry in payload.get("entry", []):
            for change in entry.get("changes", []):
                value = change.get("value", {})
                phone_number_id = value.get("metadata", {}).get("phone_number_id")
                if not phone_number_id:
                    continue

                conn = whatsapp_collection.find_one({"phoneNumberId": phone_number_id})
                if not conn:
                    print("WhatsApp message for an unknown Phone Number ID:", phone_number_id)
                    continue

                contacts = {
                    c.get("wa_id"): (c.get("profile") or {}).get("name")
                    for c in value.get("contacts", [])
                }
                for message in value.get("messages", []):
                    _handle_incoming_whatsapp_message(conn["ownerId"], conn, message, contacts)
    except Exception as e:
        print("WhatsApp webhook processing error:", e)


# Meta sends every new customer message here
@app.post("/api/webhook/whatsapp")
async def receive_whatsapp_webhook(request: Request, background_tasks: BackgroundTasks):
    raw = await request.body()

    # Optional safety check: only accept requests really signed by Meta
    app_secret = os.getenv("WHATSAPP_APP_SECRET")
    if app_secret:
        signature = request.headers.get("X-Hub-Signature-256", "")
        expected = "sha256=" + hmac.new(app_secret.encode("utf-8"), raw, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected):
            raise HTTPException(status_code=403, detail="Invalid signature")

    try:
        payload = json.loads(raw)
    except Exception:
        return {"status": "ignored"}

    # Reply to Meta immediately; the bot works in the background
    background_tasks.add_task(_process_whatsapp_payload, payload)
    return {"status": "received"}