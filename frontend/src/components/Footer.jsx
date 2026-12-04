import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-11 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <Link to="/" className="text-xl font-extrabold tracking-tight text-ink">Magic<span className="text-brand">Property</span></Link>
          <p className="mt-3 max-w-md text-sm leading-7 text-muted">A connected platform for property opportunities, real-estate services, professionals and the knowledge needed to build long-term assets in Nepal.</p>
          <p className="mt-4 text-sm font-semibold text-brand">Build assets. Create wealth.</p>
        </div>
        <div>
          <h3 className="text-sm font-bold text-ink">Explore</h3>
          <div className="mt-4 flex flex-col gap-3 text-sm text-muted">
            <Link to="/" className="hover:text-brand">Marketplace</Link>
            <Link to="/property" className="hover:text-brand">Properties</Link>
            <Link to="/service" className="hover:text-brand">Services</Link>
            <Link to="/professional" className="hover:text-brand">Professionals</Link>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-bold text-ink">About MagicProperty</h3>
          <div className="mt-4 flex flex-col gap-3 text-sm text-muted">
            <Link to="/register-interest" className="hover:text-brand">Register your interest</Link>
            <Link to="/roadmap" className="hover:text-brand">Platform roadmap</Link>
            <Link to="/login" className="hover:text-brand">Log in</Link>
            <Link to="/register" className="hover:text-brand">Create account</Link>
          </div>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} MagicProperty. All rights reserved.</p>
          <p>Powered by jTech</p>
        </div>
      </div>
    </footer>
  );
}
