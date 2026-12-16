
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useAuth } from "../components/AuthProvider";
import {
  InquiryForm,
  Reviews,
  ServiceRequestForm,
} from "../components/DetailActions";
import FeedCard from "../components/FeedCard";
import { SkeletonCard } from "../components/bits";
import { getFeed, getItem } from "../lib/api";
import {
  SITE_URL,
  TYPE_META,
  detailHref,
  isFeedType,
  money,
} from "../lib/meta";
import { useSeo } from "../lib/seo";
import NotFound from "./NotFound";

function describe(c) {
  switch (c.type) {
    case "property":
      return `${c.title} — ${c.property_type} in ${c.location_label}${c.price ? `, ${money(c.price)}` : ""}.`;

    case "service":
      return `${c.title}: ${c.description || c.category}. ${
        c.price != null ? `From ${money(c.price, c.currency)}.` : ""
      }`.trim();

    default:
      return `${c.title}, ${c.profession} with ${c.experience_yrs} years experience.${
        c.skills?.length ? ` Skills: ${c.skills.join(", ")}.` : ""
      }`;
  }
}

function jsonLd(c) {
  const url = `${SITE_URL}${detailHref(c.type, c.id)}`;

  switch (c.type) {
    case "property":
      return {
        "@context": "https://schema.org",
        "@type": "RealEstateListing",
        name: c.title,
        url,
        description: describe(c),
        datePosted: c.created_at,
        ...(c.price
          ? {
              offers: {
                "@type": "Offer",
                price: c.price,
                priceCurrency: "NPR",
              },
            }
          : {}),
        contentLocation: {
          "@type": "Place",
          name: c.location_label,
          ...(c.latitude != null
            ? {
                geo: {
                  "@type": "GeoCoordinates",
                  latitude: c.latitude,
                  longitude: c.longitude,
                },
              }
            : {}),
        },
      };

    case "service":
      return {
        "@context": "https://schema.org",
        "@type": "Service",
        name: c.title,
        url,
        description: c.description,
        category: c.category,
        areaServed: "Kathmandu Valley",
        ...(c.price != null
          ? {
              offers: {
                "@type": "Offer",
                price: c.price,
                priceCurrency: c.currency,
              },
            }
          : {}),
      };

    default:
      return {
        "@context": "https://schema.org",
        "@type": "Person",
        name: c.title,
        jobTitle: c.profession,
        url,
        knowsAbout: c.skills,
        ...(c.rating_count
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: c.rating_avg,
                reviewCount: c.rating_count,
              },
            }
          : {}),
      };
  }
}

export default function DetailPage() {
  const { type, code } = useParams();

  if (!isFeedType(type)) return <NotFound />;
  if (!code || !/^\d+$/.test(code)) return <NotFound />;

  return (
    <DetailView
      key={`${type}/${code}`}
      type={type}
      code={code}
    />
  );
}

function DetailView({ type, code }) {
  const [state, setState] = useState({
    loading: true,
    card: null,
    more: [],
    error: null,
  });

  const meta = TYPE_META[type];
  const { user } = useAuth();
  const c = state.card;

  useSeo(
    c
      ? {
          title: `${c.title} · ${meta.label} ${c.code}`,
          description: describe(c),
          path: detailHref(c.type, c.id),
          image: c.image_url,
          robots:
            c.type === "property" && c.status !== "approved"
              ? "noindex, nofollow"
              : undefined,
          jsonLd: [
            jsonLd(c),
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                {
                  "@type": "ListItem",
                  position: 1,
                  name: "Home",
                  item: SITE_URL,
                },
                {
                  "@type": "ListItem",
                  position: 2,
                  name: meta.plural,
                  item: `${SITE_URL}/${c.type}`,
                },
                {
                  "@type": "ListItem",
                  position: 3,
                  name: c.title,
                },
              ],
            },
          ].filter(Boolean),
        }
      : {
          title: state.loading ? meta.plural : "Not found",
          path: `/${type}/${code}`,
          robots: state.loading ? undefined : "noindex",
        },
  );

  useEffect(() => {
    let alive = true;

    async function loadDetail() {
      try {
        const card = await getItem(type, code);

        if (!alive) return;

        if (!card) {
          setState({
            loading: false,
            card: null,
            more: [],
            error: null,
          });
          return;
        }

        let more = [];

        try {
          const feed = await getFeed({
            type,
            page: 1,
          });

          more = (feed.results || [])
            .filter((item) => String(item.id) !== String(card.id))
            .slice(0, 4);
        } catch (error) {
          console.error("Could not load related listings:", error);
        }

        if (!alive) return;

        setState({
          loading: false,
          card,
          more,
          error: null,
        });
      } catch (error) {
        console.error("Could not load listing:", error);

        if (!alive) return;

        setState({
          loading: false,
          card: null,
          more: [],
          error: error.message || "Could not load this listing.",
        });
      }
    }

    loadDetail();

    return () => {
      alive = false;
    };
  }, [type, code]);

  if (!state.loading && !c && !state.error) {
    return <NotFound />;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
      {/* Top navigation */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link to="/" className="hover:text-brand">
                Home
              </Link>
            </li>

            <li aria-hidden="true">/</li>

            <li>
              <Link to={`/${type}`} className="hover:text-brand">
                {meta.plural}
              </Link>
            </li>

            <li aria-hidden="true">/</li>

            <li className="font-mono font-semibold text-ink">
              {c?.code ?? `#${code}`}
            </li>
          </ol>
        </nav>

        <Link
          to={`/${type}`}
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-brand transition hover:border-brand hover:bg-surface/70"
        >
          <ArrowLeft size={16} />
          More {meta.plural}
        </Link>
      </div>

      {/* Error message */}
      {state.error && (
        <p
          role="alert"
          className="card mb-5 p-6 text-center text-sm text-red-700"
        >
          {state.error}
        </p>
      )}

      {/* Main listing */}
      {state.loading ? (
        <SkeletonCard />
      ) : (
        c && <FeedCard card={c} detailed />
      )}

      {/* Inquiry, service request and reviews */}
      {c && (
        <div className="mt-6 space-y-5">
          <Actions c={c} user={user} />
        </div>
      )}

      {/* Related listings */}
      {c && state.more.length > 0 && (
        <section className="mt-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-ink">
                More {meta.plural}
              </h2>
              <p className="mt-1 text-sm text-muted">
                Explore other available listings.
              </p>
            </div>

            <Link
              to={`/${type}`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
            >
              View all
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {state.more.map((item) => (
              <FeedCard
                key={`${item.type}-${item.id}`}
                card={item}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Actions({ c, user }) {
  if (c.type === "property") {
    const mine = user?.id === c.owner?.id;

    return (
      <>
        <section className="card space-y-3 p-5">
          <h2 className="text-lg font-bold text-ink">
            Interested in this property?
          </h2>

          {mine ? (
            <p className="text-sm text-muted">
              This is your listing. Manage it and reply to inquiries from your{" "}
              <Link
                to="/dashboard"
                className="font-semibold text-brand hover:underline"
              >
                dashboard
              </Link>.
            </p>
          ) : c.status !== "approved" ? (
            <p className="text-sm text-muted">
              This property is not open for inquiries right now.
            </p>
          ) : (
            <InquiryForm property={c} />
          )}
        </section>

        {c.status === "approved" && (
          <Reviews
            target={{ property: c.id }}
            ownerId={c.owner?.id}
          />
        )}
      </>
    );
  }

  if (c.type === "service") {
    const mine = user?.id === c.provider?.user;

    return (
      <section className="card space-y-3 p-5">
        <h2 className="text-lg font-bold text-ink">
          Request this service
        </h2>

        {mine ? (
          <p className="text-sm text-muted">
            This is your service. Requests appear in your{" "}
            <Link
              to="/dashboard/requests"
              className="font-semibold text-brand hover:underline"
            >
              dashboard
            </Link>.
          </p>
        ) : c.status !== "active" ? (
          <p className="text-sm text-muted">
            This service is currently unavailable.
          </p>
        ) : (
          <ServiceRequestForm service={c} />
        )}
      </section>
    );
  }

  return (
    <>
      <section className="card p-5">
        <h2 className="font-bold text-ink">Services offered</h2>

        {!c.listings?.length ? (
          <p className="mt-2 text-sm text-muted">
            No services listed yet.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {c.listings
              .filter((listing) => listing.status === "active")
              .map((listing) => (
                <li
                  key={listing.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <span>
                    <Link
                      to={detailHref("service", listing.id)}
                      className="font-semibold hover:text-brand"
                    >
                      {listing.title}
                    </Link>

                    <span className="text-muted">
                      {" · "}
                      {listing.price != null
                        ? `from ${money(listing.price)}`
                        : "price on request"}
                    </span>
                  </span>

                  <Link
                    to={detailHref("service", listing.id)}
                    className="btn btn-ghost !py-1"
                  >
                    Request →
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </section>

      <Reviews
        target={{ provider: c.id }}
        ownerId={c.user}
      />
    </>
  );
}
