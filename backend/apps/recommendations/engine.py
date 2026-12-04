
from decimal import Decimal

from django.conf import settings
from django.db.models import Avg, Count, Q
from django.utils.module_loading import import_string

from apps.inquiries.models import PropertyInquiry
from apps.properties.models import FavoriteProperty, Property
from apps.services.models import ServiceProvider


# --------------------------------------------------
# RECOMMENDATION WEIGHTS
# --------------------------------------------------

PROPERTY_WEIGHTS = {
    "category": 25,
    "location": 10,
    "price": 5,
    "bedrooms": 8,
    "area": 5,
    "features": 10,
}

PROVIDER_WEIGHTS = {
    "verified": 20,
    "category": 15,
    "location": 15,
    "experience": 1,
    "rating": 5,
}


# --------------------------------------------------
# HELPER FUNCTIONS
# --------------------------------------------------

def _norm(value):
    """Normalize text for comparison."""
    if value is None:
        return ""
    return str(value).strip().lower()


def _as_list(value):
    """Convert a value into a list."""
    if value is None:
        return []

    if isinstance(value, (list, tuple, set)):
        return list(value)

    if isinstance(value, str):
        return [item.strip() for item in value.split(",") if item.strip()]

    return [value]


def _budget_fit(price, minimum=None, maximum=None):
    """Return 1 when price is within the requested budget."""
    if price is None:
        return 0

    price = Decimal(str(price))

    if minimum is not None and price < Decimal(str(minimum)):
        return 0

    if maximum is not None and price > Decimal(str(maximum)):
        return 0

    return 1


class Scored:
    """Store a recommendation score and its explanations."""

    def __init__(self, obj):
        self.obj = obj
        self.score = 0.0
        self.reasons = []

    def add(self, points, reason):
        self.score += float(points)

        if reason not in self.reasons:
            self.reasons.append(reason)

    def result(self, key):
        return {
            key: self.obj,
            "score": self.score,
            "reasons": self.reasons,
        }


# --------------------------------------------------
# PROPERTY RECOMMENDER
# --------------------------------------------------

class PropertyRecommender:

    def preferences_from_activity(self, user):
        """Learn basic preferences from a user's favorite properties."""

        preferences = {
            "categories": set(),
            "districts": set(),
        }

        if not user or not user.is_authenticated:
            return preferences

        favorites = FavoriteProperty.objects.filter(
            user=user
        ).select_related("property")

        for favorite in favorites:
            prop = favorite.property

            if prop.category_id:
                preferences["categories"].add(prop.category_id)

            if prop.district:
                preferences["districts"].add(_norm(prop.district))

        return preferences

    def recommend(self, user, params=None, limit=10):
        params = params or {}

        if not isinstance(params, dict):
            params = dict(params)

        limit = int(params.get("limit", limit))

        category = params.get("category")
        district = params.get("district")
        municipality = params.get("municipality")

        minimum_price = params.get("min_price")
        maximum_price = params.get("max_price")

        bedrooms = params.get("bedrooms")
        minimum_area = params.get("min_area")

        features = {
            _norm(item)
            for item in _as_list(params.get("features"))
        }

        activity_preferences = self.preferences_from_activity(user)

        categories = set(activity_preferences["categories"])
        districts = set(activity_preferences["districts"])

        if category not in (None, ""):
            categories.add(int(category))

        if district:
            districts.add(_norm(district))

        # Only approved properties are recommended.
        qs = Property.objects.filter(
            status=Property.Status.APPROVED
        ).select_related("category", "seller")

        # Exclude the user's own properties.
        if user and user.is_authenticated:
            qs = qs.exclude(seller=user)

            # Exclude properties already favorited by the user.
            favorite_ids = FavoriteProperty.objects.filter(
                user=user
            ).values_list("property_id", flat=True)

            qs = qs.exclude(id__in=favorite_ids)

        # Apply explicit location filters.
        if district:
            qs = qs.filter(district__iexact=district)

        if municipality:
            qs = qs.filter(municipality__iexact=municipality)

        qs = qs.annotate(
            avg_rating=Avg(
                "reviews__rating",
                filter=Q(reviews__is_hidden=False),
            ),
            n_reviews=Count(
                "reviews",
                filter=Q(reviews__is_hidden=False),
                distinct=True,
            ),
        ).distinct()

        results = []
        W = PROPERTY_WEIGHTS

        has_preferences = any([
            category,
            district,
            municipality,
            minimum_price is not None,
            maximum_price is not None,
            bedrooms is not None,
            minimum_area is not None,
            features,
            categories,
            districts,
        ])

        for p in qs[:500]:
            scored = Scored(p)

            # Category scoring.
            if categories and p.category_id in categories:
                scored.add(
                    W["category"],
                    "Matches your preferred property type",
                )
            elif has_preferences and not categories:
                scored.add(
                    W["category"],
                    "Property type available",
                )

            # Location scoring.
            if districts and _norm(p.district) in districts:
                scored.add(
                    W["location"],
                    f"Located in {p.district}",
                )

            # Price scoring.
            if minimum_price is not None or maximum_price is not None:
                fit = _budget_fit(
                    p.price,
                    minimum_price,
                    maximum_price,
                )

                if fit:
                    scored.add(
                        W["price"],
                        "Within your price range",
                    )

            # Bedroom scoring.
            if bedrooms is not None:
                if p.bedrooms == int(bedrooms):
                    scored.add(
                        W["bedrooms"],
                        "Matches your bedroom preference",
                    )

            # Land area scoring.
            if minimum_area is not None:
                if p.land_area is not None:
                    if p.land_area >= Decimal(str(minimum_area)):
                        scored.add(
                            W["area"],
                            "Meets your minimum land area",
                        )

            # Feature scoring.
            property_features = {
                _norm(item)
                for item in (p.features or [])
            }

            matched_features = features.intersection(property_features)

            if matched_features:
                points = (
                    W["features"]
                    * len(matched_features)
                    / max(len(features), 1)
                )

                scored.add(
                    points,
                    "Matches your preferred features",
                )

            # Rating information is not part of the base score.
            if not scored.reasons:
                scored.add(
                    0,
                    "Recently listed",
                )

            results.append(scored)

        results.sort(
            key=lambda s: (
                s.score,
                s.obj.created_at,
            ),
            reverse=True,
        )

        return results[:limit]


# --------------------------------------------------
# SERVICE PROVIDER RECOMMENDER
# --------------------------------------------------

class ProviderRecommender:

    def recommend(self, user, params=None, limit=10):
        params = params or {}

        if not isinstance(params, dict):
            params = dict(params)

        limit = int(params.get("limit", limit))

        category = params.get("category")
        district = params.get("district")
        minimum_experience = params.get("min_experience")

        qs = ServiceProvider.objects.filter(
            user__is_active=True,
            listings__is_active=True,
        ).select_related("user").prefetch_related(
            "categories",
            "locations",
        )

        # Exclude the current user's own provider profile.
        if user and user.is_authenticated:
            qs = qs.exclude(user=user)

        # Apply explicit filters.
        if category not in (None, ""):
            qs = qs.filter(
                categories__id=int(category)
            )

        if district:
            qs = qs.filter(
                locations__district__iexact=district
            )

        if minimum_experience is not None:
            qs = qs.filter(
                experience_years__gte=int(minimum_experience)
            )

        qs = qs.annotate(
            avg_rating=Avg(
                "reviews__rating",
                filter=Q(reviews__is_hidden=False),
            ),
            n_reviews=Count(
                "reviews",
                filter=Q(reviews__is_hidden=False),
                distinct=True,
            ),
        ).distinct()

        results = []
        W = PROVIDER_WEIGHTS

        for provider in qs[:500]:
            scored = Scored(provider)

            # Verification scoring.
            if provider.is_verified:
                scored.add(
                    W["verified"],
                    "Verified by Magic Property",
                )

            # Category scoring.
            if category not in (None, ""):
                if provider.categories.filter(id=int(category)).exists():
                    scored.add(
                        W["category"],
                        "Matches your requested service category",
                    )
            elif provider.categories.exists():
                scored.add(
                    W["category"],
                    "Offers professional services",
                )

            # Location scoring.
            if district:
                if provider.locations.filter(
                    district__iexact=district
                ).exists():
                    scored.add(
                        W["location"],
                        f"Provides services in {district}",
                    )

            # Experience scoring.
            if provider.experience_years:
                experience_points = min(
                    provider.experience_years * W["experience"],
                    15,
                )

                scored.add(
                    experience_points,
                    f"{provider.experience_years} years of experience",
                )

            # Rating scoring.
            if provider.avg_rating is not None:
                rating_points = (
                    float(provider.avg_rating) / 5
                ) * W["rating"]

                scored.add(
                    rating_points,
                    f"Client rating: {provider.avg_rating:.1f}/5",
                )

            if not scored.reasons:
                scored.add(
                    0,
                    "Available service provider",
                )

            results.append(scored)

        results.sort(
            key=lambda s: (
                s.score,
                s.obj.experience_years,
            ),
            reverse=True,
        )

        return results[:limit]

        return results[:limit]


# --------------------------------------------------
# RECOMMENDER FACTORIES
# --------------------------------------------------

def get_property_recommender():
    recommender_path = getattr(
        settings,
        "PROPERTY_RECOMMENDER",
        None,
    )

    if recommender_path:
        return import_string(recommender_path)()

    return PropertyRecommender()


def get_provider_recommender():
    recommender_path = getattr(
        settings,
        "PROVIDER_RECOMMENDER",
        None,
    )

    if recommender_path:
        return import_string(recommender_path)()

    return ProviderRecommender()
