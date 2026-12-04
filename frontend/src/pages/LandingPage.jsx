
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useSeo } from "../lib/seo";
import { useAuth } from "../components/AuthProvider";
import { useUI } from "../components/UIProvider";
import FeedPage from "./FeedPage";

export default function LandingPage() {
  const { user, canPostProperty } = useAuth();
  const { toast, openCreate } = useUI();
  const navigate = useNavigate();
  const location = useLocation();

  useSeo({
    title: "Build assets. Create wealth.",
    description:
      "Discover property, services, professionals and practical guidance to build and grow real-estate assets in Nepal.",
    path: "/",
  });

  function startBuying() {
    if (!user) {
      navigate("/login", {
        state: {
          from: location.pathname + location.search,
        },
      });
      return;
    }

    navigate("/property");
  }

  function startSelling() {
    if (!user) {
      navigate("/register", {
        state: {
          role: "seller",
          from: "/dashboard",
        },
      });
      return;
    }

    if (canPostProperty) {
      openCreate("property");
      return;
    }

    toast(
      "Property listing creation is available to seller accounts. Please sign in with a seller account.",
    );
  }

  return (
    <main className="mp-home">
      {/* Homepage introduction */}
      <section className="mp-hero">
        <div className="mp-hero-copy">
          <span className="mp-eyebrow mp-eyebrow-dark">
            <span /> REAL ESTATE, CONNECTED
          </span>

          <h1>
            Make your next move a <em>lasting asset.</em>
          </h1>

          <p className="mp-lead">
            MagicProperty brings property opportunities, trusted professionals,
            useful services and asset-growth knowledge together in one place.
          </p>

          <div className="mp-actions">
            <Link className="mp-button mp-button-green" to="/explore">
              Explore the marketplace <span>↗</span>
            </Link>

            <Link className="mp-text-link" to="/grow">
              Discover how to grow assets <span>→</span>
            </Link>
          </div>

          <div className="mp-proof">
            <div className="mp-proof-icon">✳</div>
            <p>
              <strong>One connected journey</strong>
              <br />
              <span>Discover · Connect · Learn · Grow</span>
            </p>
          </div>
        </div>

        <div className="mp-hero-visual mp-hero-visual-live">
          <FeaturedHeroImage />

          <div className="mp-image-label">
            <span>YOUR PROPERTY JOURNEY</span>
            <strong>From opportunity to ownership.</strong>
          </div>

          <div className="mp-floating-note">
            <span className="mp-note-mark">⌂</span>
            <div>
              <strong>More than listings</strong>
              <small>People, services and knowledge</small>
            </div>
          </div>
        </div>
      </section>

      {/* Introduction with Buy and Sell actions */}
      <section className="mp-intro">
        <div>
          <span className="mp-eyebrow mp-eyebrow-dark">
            THE MAGICPROPERTY APPROACH
          </span>

          <h2>
            Everything around property.
            <br />
            <em>Finally in one place.</em>
          </h2>
        </div>

        <div className="flex flex-col items-start gap-4 lg:items-end">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand">
            What would you like to do?
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="mp-button mp-button-green"
              onClick={startBuying}
            >
              I want to buy <span>→</span>
            </button>

            <button
              type="button"
              className="mp-button mp-button-outline"
              onClick={startSelling}
            >
              I want to sell <span>↗</span>
            </button>
          </div>

          <span className="text-xs text-muted">
            Find opportunities or publish your property.
          </span>
        </div>
      </section>

      {/* Explore marketplace */}
      <FeedPage embedded />

      {/* Registration section */}
      <section className="mp-bottom-cta">
        <div>
          <span className="mp-eyebrow mp-eyebrow-dark">
            BE PART OF WHAT'S NEXT
          </span>

          <h2>
            Build assets with <em>better knowledge.</em>
          </h2>

          <p>
            Register to access the MagicProperty experience and stay connected
            with new asset-growth resources.
          </p>
        </div>

        <Link className="mp-button mp-button-green" to="/register">
          Register <span>↗</span>
        </Link>
      </section>

      {/* Asset growth journey */}
      <section className="mp-journey">
        <div className="mp-journey-copy">
          <span className="mp-eyebrow">A CLEARER WAY FORWARD</span>

          <h2>
            Not just a place to find property. A place to{" "}
            <em>build your future.</em>
          </h2>

          <p>
            Whether you are exploring your first home, offering a professional
            service or planning your next investment, start with the step that
            matters to you.
          </p>

          <Link className="mp-button mp-button-light" to="/grow">
            Explore the asset journey <span>→</span>
          </Link>
        </div>

        <div className="mp-steps">
          <div>
            <b>01</b>
            <span>Discover</span>
            <small>Explore opportunities</small>
          </div>

          <div>
            <b>02</b>
            <span>Connect</span>
            <small>Meet the right people</small>
          </div>

          <div>
            <b>03</b>
            <span>Acquire</span>
            <small>Make informed decisions</small>
          </div>

          <div>
            <b>04</b>
            <span>Manage &amp; grow</span>
            <small>Build long-term value</small>
          </div>
        </div>
      </section>
    </main>
  );
}

function FeaturedHeroImage() {
  return (
    <img
      src="/images/realestate.jpg"
      alt="Real estate and property opportunities"
      className="h-full w-full object-cover"
    />
  );
}
