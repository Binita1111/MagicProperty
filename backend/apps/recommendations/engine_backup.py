
class PropertyRecommender:
    def preferences_from_activity(self, user):
        """Learn simple preferences from favorites and inquiries."""
        favorite_ids = set(
            FavoriteProperty.objects.filter(user=user)
            .values_list("property_id", flat=True)
        )
        inquiry_ids = set(
            PropertyInquiry.objects.filter(buyer=user)
            .values_list("property_id", flat=True)
        )

        ids = favorite_ids | inquiry_ids

        if not ids:
            return {}

        seen = Property.objects.filter(id__in=ids)

        prefs = {
            "categories": set(seen.values_list("category_id", flat=True)),
            "districts": {
                _norm(d)
                for d in seen.values_list("district", flat=True)
            },
            "features": {
                f for p in seen for f in (p.features or [])
            },
        }

        avg = seen.aggregate(a=Avg("price"))["a"]

        if avg:
            prefs["min_price"] = avg * Decimal("0.7")
            prefs["max_price"] = avg * Decimal("1.3")

        beds = [p.bedrooms for p in seen if p.bedrooms]

        if beds:
            prefs["bedrooms"] = round(sum(beds) / len(beds))

        return prefs

    def recommend(self, user, params=None, limit=10):
        params = params or {}

        authenticated = user and user.is_authenticated

        prefs = (
            self.preferences_from_activity(user)
            if authenticated else {}
        )

        explicit = bool(params)

        category = params.get("category")

        categories = (
            {category} if category
            else prefs.get("categories", set())
        )

        districts = (
            {_norm(params["district"])}
            if params.get("district")
            else prefs.get("districts", set())
        )

        lo = params.get("min_price", prefs.get("min_price"))
        hi = params.get("max_price", prefs.get("max_price"))

        bedrooms = params.get("bedrooms", prefs.get("bedrooms"))
        min_area = params.get("min_area")

        wanted_features = set(
            params.get("features") or prefs.get("features", set())
        )

        # Exclude unavailable listings and the user's own properties.
        qs = Property.objects.filter(
            status=Property.Status.APPROVED
        ).select_related("category", "seller")

        if authenticated:
            qs = qs.exclude(seller=user)

            # Do not recommend properties already favorited.
            favorite_ids = FavoriteProperty.objects.filter(
                user=user
            ).values_list("property_id", flat=True)

            qs = qs.exclude(id__in=favorite_ids)

        # Explicit filters remain hard filters.
        if category:
            qs = qs.filter(category_id=category)

        if params.get("district"):
            qs = qs.filter(
                district__iexact=params["district"]
            )

        if params.get("municipality"):
            qs = qs.filter(
                municipality__icontains=params["municipality"]
            )

        qs = qs.annotate(
            avg_rating=Avg(
                "reviews__rating",
                filter=Q(reviews__is_hidden=False)
            ),
            n_reviews=Count(
                "reviews",
                filter=Q(reviews__is_hidden=False),
                distinct=True
            )
        )

        W = PROPERTY_WEIGHTS
        results = []

        for p in qs[:500]:
            s = Scored(p)

            if categories and p.category_id in categories:
                s.add(
                    W["category"],
                    "Matches your preferred property type"
                )

            if districts and _norm(p.district) in districts:
                s.add(
                    W["location"],
                    f"Located in {p.district}"
                )

            if lo is not None or hi is not None:
                fit = _budget_fit(p.price, lo, hi)

                if fit:
                    s.add(
                        round(W["price"] * fit, 1),
                        "Within your price range"
                        if fit == 1
                        else "Close to your price range"
                    )

            if bedrooms and p.bedrooms == int(bedrooms):
                s.add(
                    W["bedrooms"],
                    f"{p.bedrooms} bedrooms"
                )

            if min_area and p.land_area and p.land_area >= Decimal(str(min_area)):
                s.add(
                    W["area"],
                    "Meets your minimum land area"
                )

            common = wanted_features & set(p.features or [])

            if common:
                s.add(
                    W["features"] * len(common) / len(wanted_features),
                    "Has: " + ", ".join(sorted(common))
                )

            if p.avg_rating:
                s.add(
                    round(p.avg_rating, 2),
                    f"Rated {p.avg_rating:.1f}/5 by users"
                )

            results.append(s)

        results.sort(
            key=lambda s: (
                s.score,
                s.obj.created_at
            ),
            reverse=True
        )

        if not explicit and not prefs:
            for s in results:
                s.reasons = s.reasons or ["Recently listed"]

        return results[:limit]
    # Recommender instances (swappable)

_property_recommender = None
_provider_recommender = None


def get_property_recommender():
    global _property_recommender

    if _property_recommender is None:
        _property_recommender = PropertyRecommender()

    return _property_recommender


def get_provider_recommender():
    global _provider_recommender

    if _provider_recommender is None:
        _provider_recommender = ProviderRecommender()

    return _provider_recommender
  
