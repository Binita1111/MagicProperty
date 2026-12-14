
import { Link } from "react-router-dom";
import { useSeo } from "../lib/seo";

const STAGES = [
  {
    id: "P0",
    title: "Public foundation",
    description:
      "The public website and the basic ways to learn about and connect with MagicProperty.",
    items: [
      "Public MagicProperty website",
      "Platform introduction",
      "Register your interest",
    ],
    status: "Available",
  },
  {
    id: "P1",
    title: "Core marketplace",
    description:
      "The main marketplace for discovering properties, services and professionals.",
    items: [
      "User registration and login",
      "Property listings and categories",
      "Service listings",
      "Professional profiles",
      "Role-based access and listing management",
    ],
    status: "Available",
  },
  {
    id: "P2",
    title: "Smart property tools",
    description:
      "Tools to support property searches, cost estimates and planning.",
    items: [
      "Construction cost estimator",
      "AI-assisted property search",
      "Saved searches and estimates",
    ],
    status: "Planned",
  },
  {
    id: "P3",
    title: "Trust and knowledge",
    description:
      "More information and resources to help users evaluate property opportunities.",
    items: [
      "Property reviews and verification features",
      "Housing finance information and calculators",
      "Real-estate learning resources",
    ],
    status: "Planned",
  },
  {
    id: "P4",
    title: "Connected community",
    description:
      "Features to improve communication and make property discovery more accessible.",
    items: [
      "Community features and notifications",
      "Map-based property search",
      "Nepali-language AI assistance",
    ],
    status: "Planned",
  },
  {
    id: "P5",
    title: "Asset management",
    description:
      "Tools to help property owners organise records and manage ongoing responsibilities.",
    items: [
      "Property records and document storage",
      "Rental and maintenance records",
      "Asset statements",
    ],
    status: "Planned",
  },
  {
    id: "P6",
    title: "Growth and reinvestment",
    description:
      "Long-term tools for reviewing property performance and planning future decisions.",
    items: [
      "Asset performance insights",
      "Long-term asset growth planning",
      "Reinvestment information and guidance",
    ],
    status: "Planned",
  },
];

const headingFont = "font-['Playfair_Display',Georgia,serif]";

export default function RoadmapPage() {
  useSeo({
    title: "MagicProperty Roadmap",
    description:
      "Explore the current marketplace foundation and planned development direction of MagicProperty.",
    path: "/roadmap",
  });

  return (
    <main className="min-h-screen bg-[#faf9f4] text-[#26342c] dark:bg-[#111b17] dark:text-[#e7eee8]">
      {/* Hero */}
      <section className="bg-[#315b45] px-5 py-16 text-white sm:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-[#dce8d9]">
            MAGICPROPERTY / ROADMAP
          </p>

          <h1
            className={`${headingFont} max-w-3xl text-4xl font-semibold leading-tight sm:text-5xl`}
          >
            Our development roadmap
          </h1>

          <p className="mt-5 max-w-2xl text-sm leading-7 text-[#d3ddd6] sm:text-base">
            See what is available today and what we plan to build next for
            the MagicProperty platform.
          </p>

          <Link
            to="/register-interest"
            className="mt-7 inline-flex items-center gap-2 border-b border-[#dce8d9] pb-1 text-sm font-semibold text-white transition hover:text-[#dce8d9]"
          >
            Register your interest <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </section>

      {/* Overview */}
      <section className="px-5 py-12 sm:py-16">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col justify-between gap-6 border-b border-[#dfe6dc] pb-7 dark:border-[#34443a] sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#52745c] dark:text-[#a6c3aa]">
                DEVELOPMENT PLAN
              </p>

              <h2
                className={`${headingFont} mt-3 text-3xl font-semibold sm:text-4xl`}
              >
                Platform stages
              </h2>

              <p className="mt-3 max-w-xl text-sm leading-6 text-[#68766c] dark:text-[#aab8ad]">
                The roadmap outlines the current platform and its planned
                development. Future features and timelines may change.
              </p>
            </div>

            <div className="flex flex-wrap gap-5 text-xs text-[#68766c] dark:text-[#aab8ad]">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#477c62]" />
                Available
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#b4a879]" />
                Planned
              </span>
            </div>
          </div>

          {/* Timeline */}
          <div className="mt-8">
            {STAGES.map((stage, index) => {
              const available = stage.status === "Available";

              return (
                <article
                  key={stage.id}
                  className="grid gap-4 border-b border-[#e1e7de] py-7 dark:border-[#34443a] sm:grid-cols-[90px_minmax(0,1fr)] sm:gap-8"
                >
                  <div className="flex items-start gap-3 sm:block">
                    <span
                      className={`inline-flex min-w-12 items-center justify-center px-2 py-1.5 text-xs font-bold ${
                        available
                          ? "bg-[#e6efe6] text-[#315c43] dark:bg-[#263e31] dark:text-[#b8d6bd]"
                          : "bg-[#f0eee5] text-[#827b5d] dark:bg-[#39372c] dark:text-[#d1c69a]"
                      }`}
                    >
                      {stage.id}
                    </span>

                    <span className="pt-1 text-xs text-[#89948b] sm:mt-3 sm:block dark:text-[#91a196]">
                      Phase {index}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="text-lg font-semibold text-[#263b30] dark:text-[#e7eee8] sm:text-xl">
                        {stage.title}
                      </h3>

                      <span
                        className={`text-[11px] font-semibold ${
                          available
                            ? "text-[#477c62] dark:text-[#a6c3aa]"
                            : "text-[#94865c] dark:text-[#cbbd8b]"
                        }`}
                      >
                        {stage.status}
                      </span>
                    </div>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68766c] dark:text-[#aab8ad]">
                      {stage.description}
                    </p>

                    <ul className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                      {stage.items.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-3 text-sm leading-5 text-[#46564a] dark:text-[#c3cec5]"
                        >
                          <span
                            className={`mt-1 text-xs ${
                              available
                                ? "text-[#477c62]"
                                : "text-[#a99b70]"
                            }`}
                          >
                            {available ? "✓" : "—"}
                          </span>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Closing */}
          <div className="mt-12 flex flex-col justify-between gap-5 border-t border-[#dfe6dc] pt-8 dark:border-[#34443a] sm:flex-row sm:items-center">
            <div>
              <h2 className={`${headingFont} text-2xl font-semibold`}>
                Have an idea for MagicProperty?
              </h2>

              <p className="mt-2 text-sm text-[#68766c] dark:text-[#aab8ad]">
                Share your feedback and help us shape future development.
              </p>
            </div>

            <Link
              to="/register-interest"
              className="inline-flex w-fit items-center gap-2 bg-[#315b45] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#244735] dark:bg-[#477c62] dark:hover:bg-[#56856d]"
            >
              Register your interest <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
