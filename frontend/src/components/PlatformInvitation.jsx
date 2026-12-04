
import { Link } from "react-router-dom";

export default function PlatformInvitation() {
  return (
    <section className="relative isolate overflow-hidden rounded-[28px] border border-[#e5eadf] bg-[#f5f7ef] px-6 py-10 text-[#263b2d] shadow-sm sm:px-10 sm:py-12 lg:px-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-28 -z-10 h-72 w-72 rounded-full border-[42px] border-[#527653]/10"
      />

      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.25fr)_auto]">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#66865d]">
            Be part of MagicProperty
          </p>

          <h2 className="mt-4 max-w-3xl font-serif text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-[46px]">
            Find opportunities. Connect with the right people.
          </h2>

          <p className="mt-5 max-w-3xl text-sm leading-7 text-[#667468] sm:text-base">
            Join a connected property marketplace for buyers, sellers, owners,
            investors, brokers, valuers, engineers, designers, contractors,
            suppliers and other property professionals.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
          <Link
            to="/register-interest"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#527653] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#426344]"
          >
            Register your interest
          </Link>

          <Link
            to="/roadmap"
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#527653]/40 px-6 py-3 text-sm font-bold text-[#426344] transition hover:border-[#527653] hover:bg-[#527653]/5"
          >
            See the roadmap
          </Link>
        </div>
      </div>
    </section>
  );
}
