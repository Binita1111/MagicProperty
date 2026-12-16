
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  MapPin,
  BedDouble,
  Bath,
  Ruler,
  Building2,
  MapPinned,
  FileCheck,
  BriefcaseBusiness,
  BadgeCheck,
  GraduationCap,
  Clock3,
  Star,
  Share2,
  Bookmark,
} from "lucide-react";

import {
  TYPE_META,
  detailHref,
  money,
  titleCase,
} from "../lib/meta";
import { toggleFavorite } from "../lib/api";
import { useAuth } from "./AuthProvider";
import { Avatar, Chip, Placeholder, Stars, StatusPill } from "./bits";
import { useUI } from "./UIProvider";

const AREA_UNIT = {
  sqft: "sq. ft",
  ropani: "ropani",
  aana: "aana",
  bigha: "bigha",
  kattha: "kattha",
  dhur: "dhur",
};

function heading(c) {
  return c.type === "professional"
    ? `${c.title} · ${c.profession}`
    : c.title;
}

function uploaderName(c) {
  if (c.type === "property") return c.owner?.name || "Property owner";
  if (c.type === "service") return c.provider?.name || "Service provider";
  return c.title;
}

function categoryName(c) {
  if (c.type === "property") return c.property_type || "Property";
  if (c.type === "service") return c.category || "Service";
  return c.profession || "Professional";
}

function priceLabel(c) {
  if (c.type === "property") {
    return c.price != null ? money(c.price) : "Price on request";
  }

  if (c.type === "service") {
    return c.price != null
      ? `From ${money(c.price, c.currency)}`
      : "Price on request";
  }

  return null;
}

function locationLabel(c) {
  return c.location_label || c.address || "";
}

function locationHref(card) {
  if (card.latitude != null && card.longitude != null) {
    return `https://www.google.com/maps?q=${card.latitude},${card.longitude}`;
  }

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    locationLabel(card),
  )}`;
}

function placeholderCaption(c) {
  if (c.type === "property") return locationLabel(c) || "Property";
  if (c.type === "service") return c.category || "Service";
  return c.profession || "Professional";
}

function SectionHeading({ children }) {
  return (
    <h2 className="mb-2 text-sm font-bold text-ink">
      {children}
    </h2>
  );
}

/* ---------------- PROPERTY LAYOUT ---------------- */

function PropertyDetailGrid({ c }) {
  const details = [
    {
      label: "Bedrooms",
      value: c.bedrooms,
      icon: BedDouble,
    },
    {
      label: "Bathrooms",
      value: c.bathrooms,
      icon: Bath,
    },
    {
      label: "Land area",
      value:
        c.land_area != null && c.land_area !== ""
          ? `${c.land_area} ${AREA_UNIT[c.area_unit] || c.area_unit || ""}`.trim()
          : null,
      icon: Ruler,
    },
    {
      label: "Built-up area",
      value: c.building_area
        ? `${c.building_area} sq. ft`
        : null,
      icon: Building2,
    },
    {
      label: "Ward",
      value: c.ward,
      icon: MapPinned,
    },
    {
      label: "Ownership",
      value: c.ownership_type ? titleCase(c.ownership_type) : null,
      icon: FileCheck,
    },
  ].filter((item) => item.value != null && item.value !== "");

  return (
    <div className="mt-4">
      {details.length > 0 && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
          {details.map(({ label, value, icon: Icon }) => (
            <div key={label} className="min-w-0">
              <div className="flex items-center gap-1.5 text-muted">
                <Icon size={16} strokeWidth={1.8} className="shrink-0" />
                <span className="text-xs font-medium">{label}</span>
              </div>

              <p className="mt-1.5 break-words text-base font-bold text-ink">
                {value}
              </p>
            </div>
          ))}
        </div>
      )}

      {c.features?.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <div className="flex flex-wrap gap-2">
            {c.features.map((feature) => (
              <span
                key={feature}
                className="inline-flex items-center rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink"
              >
                {feature}
              </span>
            ))}
          </div>
        </div>
      )}

      {c.latitude != null && c.longitude != null && (
        <a
          href={locationHref(c)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex text-sm font-semibold text-brand hover:underline"
        >
          View on Google Maps
        </a>
      )}
    </div>
  );
}

function PropertyDetailLayout({ card, meta }) {
  const images = card.images?.length
    ? card.images
    : card.image_url
      ? [card.image_url]
      : [];

  return (
    <div className="grid items-start gap-5 p-4 sm:p-6 lg:grid-cols-2 lg:gap-6">
      <section className="min-w-0">
        {images.length > 0 ? (
          <img
            src={images[0]}
            alt={card.title}
            loading="lazy"
            className="h-[320px] w-full rounded-xl object-cover sm:h-[420px]"
          />
        ) : (
          <div className="h-[320px] overflow-hidden rounded-xl sm:h-[420px]">
            <Placeholder
              type={card.type}
              caption={placeholderCaption(card)}
              tall
            />
          </div>
        )}

        {images.length > 1 && (
          <div className="mt-2 grid grid-cols-3 gap-2">
            {images.slice(1, 4).map((src, index) => (
              <img
                key={`${src}-${index}`}
                src={src}
                alt={`${card.title} image ${index + 2}`}
                loading="lazy"
                className="h-20 w-full rounded-lg object-cover sm:h-24"
              />
            ))}
          </div>
        )}
      </section>

      <section className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand">
            {meta.label} · {card.code}
          </p>
          <StatusPill status={card.status} />
        </div>

        <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl">
          {heading(card)}
        </h1>

        {card.description && (
          <p className="mt-2 text-sm leading-5 text-muted">
            {card.description}
          </p>
        )}

        {locationLabel(card) && (
          <a
            href={locationHref(card)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex items-center gap-2 text-sm text-muted hover:text-brand"
          >
            <MapPin size={16} className="shrink-0 text-brand" />
            {locationLabel(card)}
          </a>
        )}

        <div className="mt-3 border-b border-line pb-3">
          <p className="text-xs font-medium text-muted">Price</p>
          <p className="mt-0.5 text-2xl font-bold text-brand">
            {priceLabel(card)}
          </p>
        </div>

        <PropertyDetailGrid c={card} />
      </section>
    </div>
  );
}

/* ---------------- SERVICE LAYOUT ---------------- */

function ServiceDetailLayout({ card, meta }) {
  return (
    <div className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-surface px-2.5 py-1 text-xs font-semibold text-brand">
          <BriefcaseBusiness size={14} />
          {categoryName(card)}
        </span>

        <StatusPill status={card.status} />
      </div>

      <div className="mt-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand">
          {meta.label} · {card.code}
        </p>

        <h1 className="mt-1.5 text-xl font-bold leading-tight text-ink sm:text-2xl">
          {card.title}
        </h1>

        {locationLabel(card) && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
            <MapPin size={15} className="shrink-0 text-brand" />
            {locationLabel(card)}
          </p>
        )}
      </div>

      <div className="mt-4 border-y border-line py-3">
        <p className="text-xs text-muted">Starting price</p>
        <p className="mt-0.5 text-xl font-bold text-brand">
          {priceLabel(card)}
        </p>
      </div>

      {card.description && (
        <section className="mt-4">
          <SectionHeading>About this service</SectionHeading>
          <p className="text-sm leading-6 text-muted">
            {card.description}
          </p>
        </section>
      )}

      {card.tier && (
        <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
          <span className="text-sm text-muted">Service tier</span>
          <span className="text-sm font-semibold text-ink">
            {titleCase(card.tier)}
          </span>
        </div>
      )}
    </div>
  );
}

/* ---------------- PROFESSIONAL LAYOUT ---------------- */

function ProfessionalDetailLayout({ card, meta }) {
  const skills = [
    ...(card.categories || []),
    ...(card.skills || []).filter(
      (skill) => !(card.categories || []).includes(skill),
    ),
  ];

  return (
    <div className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand">
          {meta.label} · {card.code}
        </p>

        <div className="flex items-center gap-2">
          {card.is_verified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-brand">
              <BadgeCheck size={13} />
              Verified
            </span>
          )}

          <StatusPill status={card.status} />
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surface">
          <Avatar name={card.title} type="professional" />
        </div>

        <div className="min-w-0">
          <h1 className="text-xl font-bold leading-tight text-ink">
            {card.title}
          </h1>

          <p className="mt-0.5 text-sm text-muted">
            {card.profession || "Professional"}
          </p>

          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <Stars value={card.rating_avg} />

            <span className="font-semibold text-ink">
              {card.rating_avg || "New"}
            </span>

            {card.rating_count > 0 && (
              <span>({card.rating_count} reviews)</span>
            )}

            {card.experience_yrs != null && (
              <span>· {card.experience_yrs} years experience</span>
            )}
          </div>
        </div>
      </div>

      {card.bio && (
        <section className="mt-4">
          <SectionHeading>About</SectionHeading>
          <p className="text-sm leading-6 text-muted">
            {card.bio}
          </p>
        </section>
      )}

      {card.qualifications && (
        <section className="mt-4">
          <SectionHeading>Qualifications</SectionHeading>
          <p className="text-sm leading-6 text-muted">
            {card.qualifications}
          </p>
        </section>
      )}

      {skills.length > 0 && (
        <section className="mt-4">
          <SectionHeading>Skills and expertise</SectionHeading>

          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink"
              >
                {skill}
              </span>
            ))}
          </div>
        </section>
      )}

      {locationLabel(card) && (
        <div className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-sm text-muted">
          <MapPin size={15} className="shrink-0 text-brand" />
          {locationLabel(card)}
        </div>
      )}
    </div>
  );
}

/* ---------------- MAIN FEED CARD ---------------- */

function PropertyFacts({ card }) {
  const facts = [];

  if (card.bedrooms != null && card.bedrooms !== "") {
    facts.push(`${card.bedrooms} Beds`);
  }

  if (card.bathrooms != null && card.bathrooms !== "") {
    facts.push(`${card.bathrooms} Baths`);
  }

  if (card.land_area != null && card.land_area !== "") {
    facts.push(
      `${card.land_area} ${AREA_UNIT[card.area_unit] || card.area_unit || ""}`.trim(),
    );
  }

  return facts.length ? (
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
      {facts.map((fact) => (
        <span key={fact} className="text-sm font-semibold text-ink">
          {fact}
        </span>
      ))}
    </div>
  ) : null;
}

function CardInformation({ card }) {
  if (card.type === "property") {
    return (
      <>
        <h2 className="text-base font-bold leading-snug text-ink">
          {card.title}
        </h2>

        <p className="mt-1 text-xs font-semibold text-brand">
          {categoryName(card)}
        </p>

        <PropertyFacts card={card} />

        {card.features?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {card.features.slice(0, 3).map((feature) => (
              <span
                key={feature}
                className="rounded-full bg-surface px-2.5 py-1 text-[11px] font-medium text-muted"
              >
                {feature}
              </span>
            ))}
          </div>
        )}
      </>
    );
  }

  if (card.type === "service") {
    return (
      <>
        <p className="text-sm font-semibold text-brand">
          {categoryName(card)}
        </p>

        <h2 className="mt-2 line-clamp-2 text-lg font-bold text-ink">
          {card.title}
        </h2>

        {locationLabel(card) && (
          <p className="mt-3 text-sm text-muted">
            {locationLabel(card)}
          </p>
        )}

        <p className="mt-3 text-sm font-semibold text-brand">
          {priceLabel(card)}
        </p>

        {card.provider?.verified && (
          <span className="mt-3 inline-flex rounded-full bg-surface px-3 py-1.5 text-xs text-brand">
            Verified provider
          </span>
        )}
      </>
    );
  }

  return (
    <>
      <p className="text-sm font-semibold text-brand">
        {categoryName(card)}
      </p>

      <h2 className="mt-2 line-clamp-2 text-lg font-bold text-ink">
        {card.title}
      </h2>

      {locationLabel(card) && (
        <p className="mt-3 text-sm text-muted">
          {locationLabel(card)}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
        <Stars value={card.rating_avg} />

        <span className="font-semibold text-ink">
          {card.rating_avg || "New"}
        </span>

        {card.rating_count > 0 && (
          <span>({card.rating_count})</span>
        )}

        {card.experience_yrs != null && (
          <span>· {card.experience_yrs} years experience</span>
        )}
      </div>

      {card.is_verified && (
        <span className="mt-3 inline-flex rounded-full bg-surface px-3 py-1.5 text-xs text-brand">
          Verified professional
        </span>
      )}
    </>
  );
}

export default function FeedCard({ card, detailed = false }) {
  const { toast } = useUI();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [saved, setSaved] = useState(card.liked);
  const [busy, setBusy] = useState(false);

  const meta = TYPE_META[card.type];
  const href = detailHref(card.type, card.id);
  const publisher = uploaderName(card);

  const profileHref =
    card.type === "service" && card.provider?.id
      ? detailHref("professional", card.provider.id)
      : card.type === "professional"
        ? detailHref("professional", card.id)
        : null;

  async function onSave() {
    if (!user) {
      toast("Log in to save properties");
      navigate("/login", {
        state: { from: location.pathname + location.search },
      });
      return;
    }

    if (busy) return;

    const next = !saved;
    setSaved(next);
    setBusy(true);

    try {
      await toggleFavorite(card, next);
      toast(next ? "Saved to your favourites" : "Removed from favourites");
    } catch (error) {
      setSaved(!next);
      toast(error.message || "Could not update favourites");
    } finally {
      setBusy(false);
    }
  }

  async function onShare() {
    const url = `${window.location.origin}${href}`;

    try {
      if (navigator.share) {
        await navigator.share({ title: card.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast("Link copied");
      }
    } catch {
      // Sharing was cancelled or unavailable.
    }
  }

  if (detailed) {
    return (
      <article className="card overflow-hidden">
        {card.type === "property" && (
          <PropertyDetailLayout card={card} meta={meta} />
        )}

        {card.type === "service" && (
          <ServiceDetailLayout card={card} meta={meta} />
        )}

        {card.type === "professional" && (
          <ProfessionalDetailLayout card={card} meta={meta} />
        )}

        {/* Bottom owner / provider row */}
        <div className="border-t border-line px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            {card.type !== "professional" && (
              <Avatar name={publisher} type={card.type} />
            )}

            <div className="min-w-0 flex-1">
              {card.type === "professional" ? (
                <>
                  <p className="text-sm font-semibold text-ink">
                    Professional profile
                  </p>
                  <p className="text-xs text-muted">
                    {card.profession || "Professional"}
                  </p>
                </>
              ) : (
                <>
                  <p className="truncate text-sm font-semibold text-ink">
                    {publisher}
                  </p>
                  <p className="text-xs text-muted">
                    {card.type === "property"
                      ? "Property owner"
                      : "Service provider"}
                  </p>
                </>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {card.type === "property" && (
                <button
                  type="button"
                  onClick={onSave}
                  disabled={busy}
                  aria-label={saved ? "Remove from saved" : "Save property"}
                  aria-pressed={saved}
                  className={`flex h-10 w-10 items-center justify-center rounded-lg border border-line text-xl transition hover:bg-surface disabled:opacity-50 ${
                    saved ? "text-brand" : "text-muted"
                  }`}
                >
                  {saved ? "★" : "♡"}
                </button>
              )}

              <button
                type="button"
                onClick={onShare}
                aria-label="Share listing"
                className="flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-ink transition hover:bg-surface"
              >
                <Share2 size={15} />
                <span>Share</span>
              </button>
            </div>
          </div>
        </div>

        {card.type === "property" &&
          card.status === "rejected" &&
          card.rejection_reason && (
            <p className="mx-4 mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 sm:mx-6">
              <b>Rejected:</b> {card.rejection_reason}
            </p>
          )}
      </article>
    );
  }

  return (
    <article className="card group flex h-full flex-col overflow-hidden transition duration-200 hover:-translate-y-1 hover:shadow-lg">
      <div className="relative aspect-[1.48/1] overflow-hidden bg-surface">
        <Link
          to={href}
          className="absolute inset-0 z-0 block"
          aria-label={`View ${card.title}`}
        >
          {card.image_url ? (
            <img
              src={card.image_url}
              alt={card.title}
              loading="lazy"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.035]"
            />
          ) : (
            <Placeholder
              type={card.type}
              caption={placeholderCaption(card)}
            />
          )}
        </Link>

        {locationLabel(card) && (
          <a
            href={locationHref(card)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
            aria-label={`Open ${locationLabel(card)} in Google Maps`}
            className="absolute left-3 top-3 z-10 inline-flex max-w-[65%] items-center gap-1.5 rounded-md border border-white/90 bg-transparent px-2.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-white/15"
          >
            <MapPin size={14} className="shrink-0" />
            <span className="truncate">{locationLabel(card)}</span>
          </a>
        )}

        <div className="absolute right-3 top-3 z-20 flex items-center gap-2">
          {card.type === "property" && (
            <button
              type="button"
              onClick={onSave}
              disabled={busy}
              aria-label={saved ? "Remove from saved" : "Save property"}
              aria-pressed={saved}
              className={`flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg shadow-md transition hover:scale-105 disabled:opacity-50 ${
                saved ? "text-[#315b45]" : "text-[#69736d]"
              }`}
            >
              {saved ? "★" : "♡"}
            </button>
          )}

          <button
            type="button"
            onClick={onShare}
            aria-label="Share listing"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg text-[#69736d] shadow-md transition hover:scale-105 hover:text-[#315b45]"
          >
            ↗
          </button>
        </div>

        {priceLabel(card) && (
          <span className="absolute bottom-3 left-3 z-10 max-w-[85%] truncate rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#315b45] shadow-md">
            {priceLabel(card)}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-4 pb-3 pt-3">
        <CardInformation card={card} />

        <div className="mt-auto pt-2">
          <div className="mb-2 border-t border-line" />

          <div className="flex min-w-0 items-center justify-between gap-2">
            {profileHref ? (
              <Link
                to={profileHref}
                className="flex w-[45%] min-w-0 items-center gap-1.5 hover:opacity-75"
                aria-label={`View ${publisher}'s profile`}
              >
                <span className="inline-flex shrink-0 origin-left scale-75">
                  <Avatar name={publisher} type={card.type} />
                </span>
                <p className="truncate text-xs font-semibold text-ink">
                  {publisher}
                </p>
              </Link>
            ) : (
              <div className="flex w-[45%] min-w-0 items-center gap-1.5">
                <span className="inline-flex shrink-0 origin-left scale-75">
                  <Avatar name={publisher} type={card.type} />
                </span>
                <p className="truncate text-xs font-semibold text-ink">
                  {publisher}
                </p>
              </div>
            )}

            <Link
              to={href}
              className="shrink-0 text-xs font-semibold text-brand hover:underline"
            >
              View Details
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
