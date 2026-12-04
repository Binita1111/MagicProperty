
import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-[#dce7dc] bg-[#f3f7f1]">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12">
        {/* Brand section */}
        <div className="lg:col-span-2">
          <Link
            to="/"
            className="inline-block text-2xl font-extrabold tracking-tight text-[#244b32]"
          >
            Magic<span className="text-[#6b9b58]">Property</span>
          </Link>

          <p className="mt-4 max-w-md text-sm leading-7 text-[#647568]">
            A connected platform for property opportunities, real-estate
            services, professionals and the knowledge needed to build
            long-term assets in Nepal.
          </p>

          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#d6e5d2] bg-white px-4 py-2">
            <span className="h-2 w-2 rounded-full bg-[#6b9b58]" />
            <p className="text-xs font-bold tracking-wide text-[#315c3b]">
              Build assets. Create wealth.
            </p>
          </div>
        </div>

        {/* Explore links */}
        <div>
          <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-[#244b32]">
            Explore
          </h3>

          <div className="mt-5 flex flex-col gap-3 text-sm text-[#647568]">
            <Link to="/" className="transition-colors hover:text-[#315c3b]">
              Marketplace
            </Link>
            <Link to="/property" className="transition-colors hover:text-[#315c3b]">
              Properties
            </Link>
            <Link to="/service" className="transition-colors hover:text-[#315c3b]">
              Services
            </Link>
            <Link to="/professional" className="transition-colors hover:text-[#315c3b]">
              Professionals
            </Link>
          </div>
        </div>

        {/* About links */}
        <div>
          <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-[#244b32]">
            About MagicProperty
          </h3>

          <div className="mt-5 flex flex-col gap-3 text-sm text-[#647568]">
            <Link to="/register-interest" className="transition-colors hover:text-[#315c3b]">
              Register your interest
            </Link>
            <Link to="/roadmap" className="transition-colors hover:text-[#315c3b]">
              Platform roadmap
            </Link>
            <Link to="/login" className="transition-colors hover:text-[#315c3b]">
              Log in
            </Link>
            <Link to="/register" className="transition-colors hover:text-[#315c3b]">
              Create account
            </Link>
          </div>
        </div>
      </div>

      {/* Copyright section */}
      <div className="border-t border-[#dce7dc] bg-[#eaf1e7]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 text-xs text-[#647568] sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} MagicProperty. All rights reserved.
          </p>

          <p>
            Powered by <span className="font-bold text-[#315c3b]">jTech</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
