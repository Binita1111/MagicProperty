
import { Link } from "react-router-dom";
import { useSeo } from "../lib/seo";

const STAGES = [
  {
    id: "P0",
    title: "Public foundation",
    description:
      "The public-facing foundation of MagicProperty, introducing the platform and allowing interested people to connect with the project.",
    items: [
      "Public MagicProperty website",
      "Introduction to the marketplace and platform",
      "Register-your-interest form",
    ],
    status: "Available",
    statusType: "available",
  },
  {
    id: "P1",
    title: "Core marketplace",
    description:
      "The core marketplace brings property opportunities, services and professionals together so users can explore the real-estate ecosystem.",
    items: [
      "User registration and login",
      "Property listings and categories",
      "Service listings",
      "Professional profiles",
      "Role-based access and listing management",
    ],
    status: "Available",
    statusType: "available",
  },
  {
    id: "P2",
    title: "Smart property tools",
    description:
      "A future set of tools intended to help users estimate costs, search more effectively and organise property decisions.",
    items: [
      "Construction cost estimator",
      "AI-assisted property search",
      "Saved searches and estimates",
    ],
    status: "Planned",
    statusType: "planned",
  },
  {
    id: "P3",
    title: "Trust and knowledge",
    description:
      "Resources and features intended to help users assess opportunities, understand property-related topics and make informed decisions.",
    items: [
      "Property reviews and verification features",
      "Housing finance information and calculators",
      "Real-estate learning resources",
    ],
    status: "Planned",
    statusType: "planned",
  },
  {
    id: "P4",
    title: "Connected community",
    description:
      "Features intended to improve communication and make property discovery more accessible across different locations and languages.",
    items: [
      "Community features and notifications",
      "Map-based property search",
      "Nepali-language AI assistance",
    ],
    status: "Planned",
    statusType: "planned",
  },
  {
    id: "P5",
    title: "Asset management",
    description:
      "Tools intended to help property owners organise their property information and keep track of ongoing responsibilities.",
    items: [
      "Property records and document storage",
      "Rental and maintenance records",
      "Asset statements",
    ],
    status: "Planned",
    statusType: "planned",
  },
  {
    id: "P6",
    title: "Growth and reinvestment",
    description:
      "Long-term tools intended to help users understand their assets, review performance and consider future property decisions.",
    items: [
      "Asset performance insights",
      "Long-term asset growth planning",
      "Reinvestment information and guidance",
    ],
    status: "Planned",
    statusType: "planned",
  },
];

export default function RoadmapPage() {
  useSeo({
    title: "MagicProperty Roadmap",
    description:
      "Explore the current marketplace foundation and planned development direction of MagicProperty.",
    path: "/roadmap",
  });

  return (
    <main className="min-h-screen bg-[#f7f8f3] px-4 py-10 sm:py-14">
      <div className="mx-auto max-w-6xl">
        {/* Hero */}
        <section className="overflow-hidden rounded-[28px] border border-[#e2e9df] bg-[#edf3e9] px-6 py-10 sm:px-10 sm:py-14">
          <span className="inline-flex rounded-full border border-[#d5e2d2] bg-white/80 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#52765a]">
            THE MAGICPROPERTY ROADMAP
          </span>

          <h1 className="mt-5 max-w-3xl font-serif text-4xl font-bold leading-tight text-[#263b2d] sm:text-5xl">
            Building a better way to
            <br />
            <em className="font-normal text-[#557b5c]">
              discover and grow assets.
            </em>
          </h1>

          <p className="mt-5 max-w-2xl text-sm leading-7 text-[#627064] sm:text-base">
            MagicProperty is being developed as a connected real-estate
            platform. It starts with a marketplace for properties, services
            and professionals, with a longer-term direction towards property
            knowledge, management and asset growth.
          </p>

          <Link
            to="/register-interest"
            className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#315c3b] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#254a2e]"
          >
            Register your interest <span>↗</span>
          </Link>

          <div className="mt-9 flex flex-wrap gap-3">
            <div className="rounded-xl border border-[#dce6d8] bg-white/80 px-4 py-3">
              <span className="block text-xs text-[#7b897d]">
                Current focus
              </span>
              <strong className="mt-1 block text-sm text-[#315c3b]">
                Real-estate marketplace
              </strong>
            </div>

            <div className="rounded-xl border border-[#dce6d8] bg-white/80 px-4 py-3">
              <span className="block text-xs text-[#7b897d]">
                Long-term direction
              </span>
              <strong className="mt-1 block text-sm text-[#315c3b]">
                Asset growth and management
              </strong>
            </div>
          </div>
        </section>

        {/* Roadmap introduction */}
        <section className="mt-14">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#557b5c]">
              DEVELOPMENT JOURNEY
            </span>

            <h2 className="mt-3 font-serif text-3xl font-bold text-[#263b2d] sm:text-4xl">
              From marketplace to
              <em className="text-[#557b5c]"> asset-growth platform.</em>
            </h2>

            <p className="mt-4 text-sm leading-7 text-[#68756a]">
              This roadmap shows the current platform foundation and the
              features being considered for future development. It describes
              the product direction, not guaranteed release dates.
            </p>
          </div>

          {/* Status explanation */}
          <div className="mt-7 flex flex-wrap gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#d5e4d4] bg-[#eaf3e8] px-3 py-2 text-xs font-semibold text-[#315c3b]">
              <span className="h-2 w-2 rounded-full bg-[#54845b]" />
              Available in the current platform
            </span>

            <span className="inline-flex items-center gap-2 rounded-full border border-[#e5e7dc] bg-white px-3 py-2 text-xs font-semibold text-[#777d61]">
              <span className="h-2 w-2 rounded-full bg-[#a3a47b]" />
              Planned for the future
            </span>
          </div>
        </section>

        {/* Roadmap stages */}
        <section className="relative mt-9 space-y-5">
          <div
            aria-hidden="true"
            className="absolute bottom-10 left-[23px] top-10 w-px bg-[#dce6d9] sm:left-[27px]"
          />

          {STAGES.map((stage) => {
            const available = stage.statusType === "available";

            return (
              <article
                key={stage.id}
                className="relative grid gap-4 rounded-2xl border border-[#e3e9df] bg-white p-5 shadow-[0_3px_14px_rgba(38,59,45,0.04)] transition hover:border-[#cbdcc8] sm:grid-cols-[56px_minmax(0,1fr)] sm:gap-5 sm:p-6"
              >
                {/* Stage number */}
                <div
                  className={`relative z-10 grid h-12 w-12 place-items-center rounded-full border-4 border-[#f7f8f3] text-xs font-extrabold shadow-sm sm:h-14 sm:w-14 ${
                    available
                      ? "bg-[#315c3b] text-white"
                      : "bg-[#edf2e9] text-[#557b5c]"
                  }`}
                >
                  {stage.id}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-lg font-bold text-[#263b2d] sm:text-xl">
                      {stage.title}
                    </h3>

                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        available
                          ? "bg-[#eaf3e8] text-[#315c3b]"
                          : "bg-[#f2f2e9] text-[#777d61]"
                      }`}
                    >
                      {stage.status}
                    </span>
                  </div>

                  <p className="mt-2 max-w-3xl text-sm leading-6 text-[#68756a]">
                    {stage.description}
                  </p>

                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {stage.items.map((item) => (
                      <div
                        key={item}
                        className="flex items-start gap-2.5 rounded-xl bg-[#f7f8f3] px-3 py-3"
                      >
                        <span
                          className={`mt-0.5 text-sm font-bold ${
                            available
                              ? "text-[#54845b]"
                              : "text-[#9a9d7c]"
                          }`}
                        >
                          {available ? "✓" : "○"}
                        </span>

                        <span className="text-sm leading-5 text-[#46564a]">
                          {item}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        {/* Closing section */}
        <section className="mt-14 rounded-[24px] bg-[#315c3b] px-6 py-9 text-white sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-9">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#c9dec6]">
              BE PART OF THE JOURNEY
            </span>

            <h2 className="mt-3 font-serif text-2xl font-bold sm:text-3xl">
              Help shape the future of MagicProperty.
            </h2>

            <p className="mt-3 text-sm leading-6 text-[#e0eadf]">
              Share your interests and ideas as the platform develops.
              Your feedback can help inform future features and resources.
            </p>
          </div>

          <Link
            to="/register-interest"
            className="mt-6 inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-[#315c3b] transition hover:bg-[#edf3e9] sm:mt-0"
          >
            Register your interest <span>↗</span>
          </Link>
        </section>
      </div>
    </main>
  );
}
