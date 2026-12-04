
import { Link } from "react-router-dom";
import { useSeo } from "../lib/seo";

const steps = [
  {
    number: "01",
    title: "Learn",
    description:
      "Build your understanding of property, ownership, finance and the decisions that influence long-term value.",
    detail: "Knowledge before decisions",
  },
  {
    number: "02",
    title: "Plan",
    description:
      "Set your goals, understand your budget and identify the type of asset that fits your needs.",
    detail: "A clear direction",
  },
  {
    number: "03",
    title: "Acquire",
    description:
      "Explore opportunities, compare options and connect with professionals who can guide your decisions.",
    detail: "Make informed choices",
  },
  {
    number: "04",
    title: "Manage",
    description:
      "Take care of your property, documents, maintenance and responsibilities over time.",
    detail: "Protect what you own",
  },
  {
    number: "05",
    title: "Grow",
    description:
      "Review your assets, understand market changes and prepare for your next opportunity.",
    detail: "Think beyond today",
  },
];

export default function GrowAssetsPage() {
  useSeo({
    title: "Grow Your Assets",
    description:
      "Explore the MagicProperty journey to learning, planning, acquiring, managing and growing real-estate assets.",
    path: "/grow",
  });

  return (
    <main className="mp-grow-page">
      {/* Hero */}
      <section className="mp-grow-hero">
        <span className="mp-eyebrow">
          BEYOND BUYING AND SELLING
        </span>

        <h1>
          Don't just own property.
          <br />
          <em>Understand its value.</em>
        </h1>

        <p>
          Building valuable assets takes more than finding the right property.
          It takes knowledge, thoughtful decisions, professional support and
          long-term planning. MagicProperty brings these parts together.
        </p>

        <div className="mp-grow-actions">
          <Link
            className="mp-button mp-button-green mp-grow-primary"
            to="/roadmap"
          >
            Explore our roadmap <span>↗</span>
          </Link>

          {/* <Link
            className="mp-grow-secondary"
            to="/#explore"
          >
            Explore the marketplace →
          </Link> */}
        </div>
      </section>

      {/* Growth journey */}
      <section className="mp-grow-content">
        <div className="mp-grow-heading">
          <span className="mp-eyebrow mp-eyebrow-dark">
            YOUR ASSET JOURNEY
          </span>

          <h2>
            Five stages.
            <br />
            <em>One long-term vision.</em>
          </h2>

          <p>
            Whether you are planning your first purchase or already managing
            property, these stages can help you understand your next step.
          </p>
        </div>

        <div className="mp-grow-steps">
          {steps.map((step) => (
            <article
              key={step.number}
              className="mp-grow-step"
            >
              <span className="mp-step-number">
                {step.number}
              </span>

              <div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
                <small>{step.detail}</small>
              </div>

              <span className="mp-step-arrow">↗</span>
            </article>
          ))}
        </div>
      </section>

      {/* Roadmap */}
      <section className="mp-grow-roadmap">
        {/* <div>
          <span className="mp-eyebrow mp-eyebrow-dark">
            WHAT COMES NEXT
          </span>

          <h2>
            Be part of what
            <br />
            <em>MagicProperty becomes.</em>
          </h2>

          <p>
            MagicProperty is growing beyond a property marketplace. Explore
            the roadmap to see the features, resources and opportunities
            planned for the platform.
          </p>
        </div>

        <Link
          className="mp-button mp-button-green"
          to="/roadmap"
        >
          View the roadmap <span>↗</span>
        </Link> */}
      </section>

      {/* Community */}
      <section className="mp-grow-callout">
        <div>
          <span className="mp-eyebrow">
            GROW TOGETHER
          </span>

          <h2>
            Better opportunities begin with the right community.
          </h2>

          <p>
            Whether you are a buyer, seller, owner, investor or property
            professional, your experience and ideas can help shape the future
            of MagicProperty.
          </p>
        </div>

        <div className="mp-grow-actions">
          <Link
            className="mp-button mp-button-light"
            to="/register-interest"
          >
            Become part of the community <span>↗</span>
          </Link>
        </div>
      </section>
    </main>
  );
}
