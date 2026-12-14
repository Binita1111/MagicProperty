
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  TYPE_META,
  detailHref,
  money,
  timeAgo,
  titleCase,
} from "../lib/meta";
import { toggleFavorite } from "../lib/api";
import { useAuth } from "./AuthProvider";
import { Avatar, Chip, KV, Placeholder, Stars, StatusPill } from "./bits";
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

function placeholderCaption(c) {
  if (c.type === "property") return locationLabel(c) || "Property";
  if (c.type === "service") return c.category || "Service";
  return c.profession || "Professional";
}

function PropertyFacts({ card }) {
  const facts = [];

  if (card.bedrooms) facts.push(`${card.bedrooms} Bedrooms`);
  if (card.bathrooms) facts.push(`${card.bathrooms} Bathrooms`);

  if (card.land_area) {
    facts.push(
      `${card.land_area} ${AREA_UNIT[card.area_unit] || card.area_unit || ""}`.trim(),
    );
  }

  if (card.building_area) {
    facts.push(`${card.building_area} sq. ft built-up`);
  }

  return facts.length > 0 ? (
    <div className="mt-3 flex flex-wrap gap-2">
      {facts.map((fact) => (
        <span
          key={fact}
          className="rounded-full bg-[#f0f1f0] px-3 py-1.5 text-xs font-medium text-[#69736d]"
        >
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
        <p className="text-sm font-semibold text-[#17618a]">
          {categoryName(card)}
        </p>

        <h2 className="mt-2 line-clamp-2 text-lg font-bold leading-snug text-[#505653]">
          {card.title}
        </h2>

        {locationLabel(card) && (
          <p className="mt-3 flex items-center gap-2 text-sm text-[#74818c]">
            <span className="shrink-0 text-base" aria-hidden="true">⌖</span>
            <span className="line-clamp-1">{locationLabel(card)}</span>
          </p>
        )}

        <PropertyFacts card={card} />

        {card.features?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {card.features.slice(0, 3).map((feature) => (
              <Chip key={feature}>{feature}</Chip>
            ))}
          </div>
        )}
      </>
    );
  }

  if (card.type === "service") {
    return (
      <>
        <p className="text-sm font-semibold text-[#17618a]">
          {categoryName(card)}
        </p>

        <h2 className="mt-2 line-clamp-2 text-lg font-bold leading-snug text-[#505653]">
          {card.title}
        </h2>

        {locationLabel(card) && (
          <p className="mt-3 flex items-center gap-2 text-sm text-[#74818c]">
            <span aria-hidden="true">⌖</span>
            <span className="line-clamp-1">{locationLabel(card)}</span>
          </p>
        )}

        <p className="mt-3 text-sm font-semibold text-[#315c3b]">
          {priceLabel(card)}
        </p>

        {card.provider?.verified && (
          <span className="mt-3 inline-flex rounded-full bg-[#eaf3e9] px-3 py-1.5 text-xs font-medium text-[#315c3b]">
            Verified provider
          </span>
        )}
      </>
    );
  }

  return (
    <>
      <p className="text-sm font-semibold text-[#17618a]">
        {categoryName(card)}
      </p>

      <h2 className="mt-2 line-clamp-2 text-lg font-bold leading-snug text-[#505653]">
        {card.title}
      </h2>

      {locationLabel(card) && (
        <p className="mt-3 flex items-center gap-2 text-sm text-[#74818c]">
          <span aria-hidden="true">⌖</span>
          <span className="line-clamp-1">{locationLabel(card)}</span>
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[#74818c]">
        <Stars value={card.rating_avg} />
        <span className="font-semibold text-[#505653]">
          {card.rating_avg || "New"}
        </span>
        {card.rating_count > 0 && <span>({card.rating_count})</span>}
        {card.experience_yrs != null && (
          <span>· {card.experience_yrs} years experience</span>
        )}
      </div>

      {card.is_verified && (
        <span className="mt-3 inline-flex rounded-full bg-[#eaf3e9] px-3 py-1.5 text-xs font-medium text-[#315c3b]">
          Verified professional
        </span>
      )}
    </>
  );
}

function DetailedBody({ c }) {
  switch (c.type) {
    case "property": {
      const rows = [
        ["Type", c.property_type],
        ["Price", money(c.price)],
        ["Owner", c.owner?.name],
      ];

      if (c.bedrooms || c.bathrooms) {
        rows.push(["Rooms", `${c.bedrooms || 0} bed · ${c.bathrooms || 0} bath`]);
      }

      if (c.land_area) {
        rows.push([
          "Land",
          `${c.land_area} ${AREA_UNIT[c.area_unit] ?? c.area_unit}`,
        ]);
      }

      if (c.building_area) rows.push(["Built-up", `${c.building_area} sq. ft`]);
      if (c.ward) rows.push(["Ward", c.ward]);
      if (c.ownership_type) rows.push(["Ownership", titleCase(c.ownership_type)]);

      if (c.latitude != null && c.longitude != null) {
        rows.push([
          "Map",
          <a
            key="map"
            className="text-brand hover:underline"
            target="_blank"
            rel="noopener noreferrer"
            href={`https://www.google.com/maps?q=${c.latitude},${c.longitude}`}
          >
            Open location
          </a>,
        ]);
      }

      return (
        <div className="space-y-3">
          {locationLabel(c) && (
            <p className="text-sm text-muted">
              📍 {locationLabel(c)}{c.address ? ` · ${c.address}` : ""}
            </p>
          )}

          {c.description && (
            <p className="text-[15px] leading-relaxed">{c.description}</p>
          )}

          <KV items={rows} />

          {c.features?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {c.features.map((feature) => (
                <Chip key={feature}>{feature}</Chip>
              ))}
            </div>
          )}

          {c.review_count > 0 && (
            <p className="flex items-center gap-2 text-sm">
              <Stars value={c.rating_avg} />
              <span className="font-semibold">{c.rating_avg}</span>
              <span className="text-muted">({c.review_count})</span>
            </p>
          )}
        </div>
      );
    }

    case "service":
      return (
        <div className="space-y-3">
          {c.description && (
            <p className="text-[15px] leading-relaxed">{c.description}</p>
          )}

          <p className="text-xl font-extrabold text-brand">
            {priceLabel(c)}
          </p>

          <KV
            items={[
              ["Category", c.category],
              [
                "Provider",
                c.provider?.id ? (
                  <Link
                    key="provider"
                    to={detailHref("professional", c.provider.id)}
                    className="text-brand hover:underline"
                  >
                    {c.provider.name}
                  </Link>
                ) : c.provider?.name,
              ],
              ["Verified", c.provider?.verified ? "Yes" : "Not yet"],
            ]}
          />
        </div>
      );

    default:
      return (
        <div className="space-y-3">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <Stars value={c.rating_avg} />
            <span className="font-semibold">{c.rating_avg || "New"}</span>
            {c.rating_count > 0 && (
              <span className="text-muted">({c.rating_count})</span>
            )}
            <span className="text-muted">· {c.experience_yrs} yrs experience</span>
            {c.is_verified && (
              <span className="font-semibold text-ok">· Verified</span>
            )}
          </p>

          {locationLabel(c) && (
            <p className="text-sm text-muted">📍 {locationLabel(c)}</p>
          )}

          {c.bio && <p className="text-[15px] leading-relaxed">{c.bio}</p>}

          {c.qualifications && (
            <p className="text-sm text-muted">
              <span className="font-semibold text-ink">Qualifications:</span>{" "}
              {c.qualifications}
            </p>
          )}

          <div className="flex flex-wrap gap-1.5">
            {(c.categories || [])
              .concat(
                (c.skills || []).filter(
                  (skill) => !(c.categories || []).includes(skill),
                ),
              )
              .map((skill) => (
                <Chip key={skill}>{skill}</Chip>
              ))}
          </div>
        </div>
      );
  }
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

  // Profile destinations use the existing detail route conventions.
  const profileHref =
    card.type === "property" && card.owner?.id
      ? detailHref("seller", card.owner.id)
      : card.type === "service" && card.provider?.id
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
      // The user may cancel the share action.
    }
  }

  if (detailed) {
    return (
      <article className="card overflow-hidden">
        <header className="flex items-start gap-3 p-4">
          <Avatar name={publisher} type={card.type} />

          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-extrabold leading-tight">
              {heading(card)}
            </h1>

            <p className="mt-1 text-xs text-muted">
              {meta.label} · {card.code} · {timeAgo(card.created_at)}
            </p>
          </div>

          <StatusPill status={card.status} />
        </header>

        <div className="px-4 pb-4">
          <DetailedBody c={card} />
        </div>

        {card.type === "property" &&
          card.status === "rejected" &&
          card.rejection_reason && (
            <p className="mx-4 mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
              <b>Rejected:</b> {card.rejection_reason}
            </p>
          )}

        {card.images?.length > 1 ? (
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {card.images.map((src) => (
              <img
                key={src}
                src={src}
                alt={card.title}
                className="h-48 w-full object-cover"
                loading="lazy"
              />
            ))}
          </div>
        ) : card.image_url ? (
          <img
            src={card.image_url}
            alt={card.title}
            className="max-h-[28rem] w-full object-cover"
            loading="lazy"
          />
        ) : (
          <Placeholder
            type={card.type}
            caption={placeholderCaption(card)}
            tall
          />
        )}

        <footer className="flex items-center justify-between border-t border-line px-3 py-2">
          {card.type === "property" ? (
            <button
              type="button"
              onClick={onSave}
              aria-pressed={saved}
              className={`btn btn-ghost ${saved ? "!text-brand" : ""}`}
            >
              {saved ? "★ Saved" : "☆ Save"}
            </button>
          ) : (
            <span />
          )}

          <button type="button" onClick={onShare} className="btn btn-ghost">
            ↗ Share
          </button>
        </footer>
      </article>
    );
  }

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-[#e4e9e5] bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg">
      {/* Listing image */}
      <div className="relative block aspect-[1.48/1] overflow-hidden bg-[#edf2ed]">
        <Link
          to={href}
          className="absolute inset-0 block"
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

          {priceLabel(card) && (
            <span className="absolute bottom-3 left-3 max-w-[85%] truncate rounded-full bg-[#d9f0ff] px-4 py-2 text-sm font-semibold text-[#17618a] shadow-sm">
              {priceLabel(card)}
            </span>
          )}
        </Link>

        {/* Save and Share replace the old status badge in the same position */}
        <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
          {card.type === "property" && (
            <button
              type="button"
              onClick={onSave}
              disabled={busy}
              aria-label={saved ? "Remove from saved" : "Save property"}
              aria-pressed={saved}
              className={`flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-lg shadow-sm transition hover:bg-white ${
                saved
                  ? "text-[#315c3b]"
                  : "text-[#69736d] hover:text-[#315c3b]"
              }`}
            >
              {saved ? "★" : "♡"}
            </button>
          )}

          <button
            type="button"
            onClick={onShare}
            aria-label="Share listing"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-lg text-[#69736d] shadow-sm transition hover:bg-white hover:text-[#17618a]"
          >
            ↗
          </button>
        </div>
      </div>

      {/* Listing information */}
      <div className="flex flex-1 flex-col px-5 pb-4 pt-4">
        <CardInformation card={card} />

        <div className="mt-auto pt-5">
          <div className="mb-3 border-t border-[#e3e7e4]" />

          <div className="flex min-w-0 items-center justify-between gap-3">
            {profileHref ? (
              <Link
                to={profileHref}
                className="flex min-w-0 items-center gap-2 transition hover:opacity-75"
                aria-label={`View ${publisher}'s profile`}
              >
                <Avatar name={publisher} type={card.type} />

                <p className="truncate text-sm font-semibold text-[#244d68]">
                  {publisher}
                </p>
              </Link>
            ) : (
              <div className="flex min-w-0 items-center gap-2">
                <Avatar name={publisher} type={card.type} />
                <p className="truncate text-sm font-semibold text-[#244d68]">
                  {publisher}
                </p>
              </div>
            )}

            <Link
              to={href}
              className="shrink-0 text-sm font-semibold text-[#1595df] transition hover:text-[#0874b4]"
            >
              View Details
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
