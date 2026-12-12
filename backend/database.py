import os
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv()

MONGODB_URI = os.getenv("MONGODB_URI")
DB_NAME = os.getenv("DB_NAME", "talkora_db")

client = MongoClient(MONGODB_URI)
db = client[DB_NAME]

# Collections for Talkora
users_collection = db["users"]
business_collection = db["businesses"]
catalog_collection = db["catalog"]
faqs_collection = db["faqs"]
orders_collection = db["orders"]
bookings_collection = db["bookings"]

# Inbox (new)
conversations_collection = db["conversations"]
messages_collection = db["messages"]

# WhatsApp Cloud API credentials, one per business owner (new)
whatsapp_collection = db["whatsapp_connections"]