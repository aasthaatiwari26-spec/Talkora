from pydantic import BaseModel
from typing import List, Optional


class SignupRequest(BaseModel):
    ownerName: str
    email: str
    password: str
    businessName: str
    category: Optional[str] = "Retail & Services"


class LoginRequest(BaseModel):
    email: str
    password: str


class BusinessProfile(BaseModel):
    name: str
    category: str
    timings: str
    location: str
    welcomeMessage: str
    afterHoursEnabled: bool = False
    openTime: str = "10:00"
    closeTime: str = "20:00"
    closedDays: List[str] = []
    afterHoursMessage: str = (
        "Hi! We're currently closed. We'll be back during our working hours. "
        "Please leave a message and we'll get back to you soon!"
    )
    upiId: str = ""
    paymentLink: str = ""


class CatalogItemCreate(BaseModel):
    name: str
    price: float
    note: Optional[str] = ""
    inStock: bool = True


class CatalogItemUpdate(BaseModel):
    # Only the fields that are sent get updated
    name: Optional[str] = None
    price: Optional[float] = None
    note: Optional[str] = None
    inStock: Optional[bool] = None


class FAQCreate(BaseModel):
    question: str
    answer: str


class OrderCreate(BaseModel):
    customerName: str
    customerPhone: Optional[str] = "Not provided"
    itemDetails: str
    amount: float = 0


class StatusUpdate(BaseModel):
    status: str


class BookingCreate(BaseModel):
    customerName: str
    customerPhone: Optional[str] = "Not provided"
    service: str
    dateTime: str


class ChatRequest(BaseModel):
    message: str
    customerName: Optional[str] = "Customer"


class ReplyRequest(BaseModel):
    text: str


class BotStatusUpdate(BaseModel):
    enabled: bool


class PauseUpdate(BaseModel):
    paused: bool


# WhatsApp (new)
class WhatsAppConnect(BaseModel):
    phoneNumberId: str
    accessToken: str