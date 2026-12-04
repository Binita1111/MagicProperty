"""Chatbot business logic: retrieve REAL platform data, ask the AI (if available), always add safety text."""
import re

from django.db.models import Q

from apps.properties.models import Property
from apps.services.models import ServiceProvider

from . import ai_client
from .models import Message

DISCLAIMER = ("This assistant gives general information only. It is AI-generated, is not verified, and is not "
              "legal, financial, valuation or engineering advice. Consult a qualified professional before making "
              "decisions, and verify any listing details directly with the seller or provider.")

SYSTEM_PROMPT = """You are the Magic Property assistant for a Nepal real estate and construction marketplace.
You help users find properties and service providers on the platform, understand property categories,
construction processes and cost estimates, and navigate the platform.

Strict rules:
- ONLY mention specific property listings or service providers that appear in the PLATFORM DATA block below.
  Never invent listings, prices, providers, laws, or statistics. If nothing matches, say so plainly.
- Everything you say is general, unverified information. Never present it as legal, financial, valuation or
  engineering advice or as a guarantee. For legal, tax, land-ownership, valuation or structural questions,
  tell the user to consult a licensed professional (lawyer, valuator, engineer).
- For costs, explain that the platform's estimator gives indicative figures only, not quotations.
- Do not promise investment returns.
- Keep answers concise and in simple English (reply in Nepali only if the user writes in Nepali).
"""

STOPWORDS = {"the", "a", "an", "in", "on", "for", "to", "of", "and", "or", "i", "me", "my", "is", "are", "with",
             "find", "need", "want", "looking", "show", "any", "have", "can", "you", "near", "please", "house",
             "property", "properties", "provider", "providers", "contractor", "about", "how", "what", "much"}
MAX_HISTORY = 10


def _keywords(text):
    return [w for w in re.findall(r"[a-zA-Z]{3,}", text.lower()) if w not in STOPWORDS][:8]


def retrieve_context(text, limit=5):
    """Look up real approved properties and providers that match the user's words."""
    words = _keywords(text)
    props, providers = [], []
    if words:
        pq = Q()
        for w in words:
            pq |= Q(title__icontains=w) | Q(district__icontains=w) | Q(municipality__icontains=w) | Q(category__name__icontains=w)
        props = list(Property.objects.filter(pq, status=Property.Status.APPROVED).select_related("category").distinct()[:limit])
        vq = Q()
        for w in words:
            vq |= Q(display_name__icontains=w) | Q(categories__name__icontains=w) | Q(locations__district__icontains=w)
        providers = list(ServiceProvider.objects.filter(vq, user__is_active=True).distinct()[:limit])
    return props, providers


def build_references(props, providers):
    return ([{"type": "property", "id": p.id, "title": p.title, "district": p.district, "price": str(p.price)} for p in props] +
            [{"type": "provider", "id": p.id, "title": p.display_name, "verified": p.is_verified} for p in providers])


def _context_block(refs):
    if not refs:
        return "PLATFORM DATA: no matching properties or providers were found."
    lines = ["PLATFORM DATA (the only listings you may mention):"]
    for r in refs:
        if r["type"] == "property":
            lines.append(f"- Property #{r['id']}: {r['title']} in {r['district']}, NPR {r['price']}")
        else:
            lines.append(f"- Provider #{r['id']}: {r['title']} ({'verified' if r['verified'] else 'unverified'})")
    return "\n".join(lines)


def fallback_reply(refs):
    if refs:
        names = "; ".join(r["title"] for r in refs[:5])
        return ("The AI assistant is temporarily unavailable, but here is what I found on the platform that may "
                f"match your message: {names}. Open the listings to see full details.")
    return ("The AI assistant is temporarily unavailable, and I could not find a matching listing or provider. "
            "You can browse properties and professionals from the main menu, use the cost estimator for an "
            "indicative construction budget, or try again shortly.")


def reply_to(conversation, user_text):
    """Store the user's message, produce an assistant reply (AI or fallback), store and return both."""
    user_msg = Message.objects.create(conversation=conversation, role=Message.Role.USER, content=user_text)
    props, providers = retrieve_context(user_text)
    refs = build_references(props, providers)
    history = list(conversation.messages.order_by("-created_at", "-id")[:MAX_HISTORY])[::-1]
    msgs = [{"role": m.role, "content": m.content} for m in history]
    system = SYSTEM_PROMPT + "\n" + _context_block(refs)
    is_fallback = False
    try:
        text = ai_client.get_client().complete(system, msgs)
    except ai_client.AIUnavailable:
        text, is_fallback = fallback_reply(refs), True
    assistant_msg = Message.objects.create(conversation=conversation, role=Message.Role.ASSISTANT, content=text,
                                           is_fallback=is_fallback, references=refs)
    if not conversation.title:
        conversation.title = user_text[:60]
    conversation.save()  # bumps updated_at
    return user_msg, assistant_msg
