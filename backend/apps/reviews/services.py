"""Review business rules, kept out of the views."""
from django.db.models import Avg, Count

from apps.inquiries.models import PropertyInquiry
from apps.properties.models import Property
from apps.services.models import ServiceProvider, ServiceRequest

from .models import Review


def rating_summary(target):
    """Average and count of visible reviews, cached for this model instance."""
    cached = getattr(target, "_cached_rating_summary", None)
    if cached is not None:
        return cached

    if isinstance(target, Property):
        field = "property"
    elif isinstance(target, ServiceProvider):
        field = "provider"
    else:
        raise TypeError("rating_summary expects a Property or ServiceProvider instance")

    agg = Review.objects.filter(**{field: target}, is_hidden=False).aggregate(avg=Avg("rating"), n=Count("id"))
    summary = {"rating_avg": round(agg["avg"], 2) if agg["avg"] else None, "review_count": agg["n"]}
    target._cached_rating_summary = summary
    return summary


def eligibility_error(user, prop=None, provider=None):
    """Return a message explaining why `user` may NOT review the target, or None if allowed."""
    if prop is not None:
        if prop.seller_id == user.id:
            return "You cannot review your own listing."
        if not PropertyInquiry.objects.filter(property=prop, buyer=user).exists():
            return "You can review a property only after sending an inquiry about it."
    if provider is not None:
        if provider.user_id == user.id:
            return "You cannot review yourself."
        if not ServiceRequest.objects.filter(requester=user, listing__provider=provider,
                                             status=ServiceRequest.Status.COMPLETED).exists():
            return "You can review a provider only after one of your service requests with them is completed."
    return None
