
import { useState } from "react";
import { Link } from "react-router-dom";
import { createInterestRegistration } from "../lib/api";
import { useSeo } from "../lib/seo";

const ROLES = [
  "buyer",
  "seller",
  "owner",
  "investor",
  "broker",
  "valuer",
  "engineer",
  "designer",
  "contractor",
  "supplier",
  "legal",
  "property manager",
  "financial institution",
  "other",
];

const INITIAL = {
  full_name: "",
  email: "",
  phone: "",
  role: "buyer",
  location: "",
  message: "",
};

export default function InterestRegistrationPage() {
  useSeo({
    title: "Register Interest | MagicProperty",
    description:
      "Register your interest in MagicProperty and connect with our growing property ecosystem.",
  });

  const [values, setValues] = useState(INITIAL);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);

  function update(event) {
    const { name, value } = event.target;

    setValues((current) => ({
      ...current,
      [name]: value,
    }));

    setErrors((current) => ({
      ...current,
      [name]: "",
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setLoading(true);
    setErrors({});

    try {
      await createInterestRegistration(values);
      setSubmitted(true);
      setValues(INITIAL);
    } catch (error) {
      setErrors(
        error?.fieldErrors || {
          general:
            error?.message ||
            "We could not submit your registration. Please try again.",
        },
      );
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-[#dce5da] bg-white px-4 py-3 text-sm text-[#263b2c] outline-none transition placeholder:text-[#9aa79b] focus:border-[#66896a] focus:ring-2 focus:ring-[#66896a]/15";

  const labelClass =
    "mb-2 block text-sm font-semibold text-[#344b38]";

  if (submitted) {
    return (
      <main className="min-h-[75vh] bg-[#f7f8f3] px-4 py-16">
        <div className="mx-auto max-w-xl rounded-3xl border border-[#e0e8dc] bg-white p-8 text-center shadow-sm sm:p-12">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-[#e9f2e7] text-3xl text-[#426d49]">
            ✓
          </div>

          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.16em] text-[#66896a]">
            Registration received
          </p>

          <h1 className="text-3xl font-bold tracking-tight text-[#263b2c]">
            Thank you for your interest!
          </h1>

          <p className="mt-4 leading-7 text-[#718074]">
            Your details have been submitted successfully. We appreciate
            your interest in MagicProperty and will get in touch when
            appropriate.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              to="/"
              className="rounded-xl bg-[#426d49] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#315638]"
            >
              Back to Home
            </Link>

            <Link
              to="/roadmap"
              className="rounded-xl border border-[#dce5da] px-6 py-3 text-sm font-semibold text-[#426d49] transition hover:bg-[#f3f7f1]"
            >
              Explore Roadmap
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f8f3]">
      {/* Hero */}
      <section className="border-b border-[#e3e9df] bg-[#edf3e9]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="max-w-3xl">
            <p className="mb-4 text-sm font-bold uppercase tracking-[0.18em] text-[#66896a]">
              Be part of MagicProperty
            </p>

            <h1 className="text-4xl font-bold leading-tight tracking-tight text-[#263b2c] sm:text-5xl">
              Let's build a better property ecosystem together.
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-8 text-[#68796b] sm:text-lg">
              Whether you want to buy, sell, invest, offer professional
              services or explore opportunities, tell us a little about
              yourself.
            </p>
          </div>
        </div>
      </section>

      {/* Form section */}
      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:py-16">
        {/* Information */}
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#66896a]">
            Register your interest
          </p>

          <h2 className="mt-3 text-3xl font-bold leading-tight text-[#263b2c]">
            Tell us how you would like to connect.
          </h2>

          <p className="mt-5 leading-8 text-[#718074]">
            MagicProperty brings together people and opportunities
            across the property ecosystem. Your registration helps us
            understand what you are looking for.
          </p>

          <div className="mt-8 space-y-5">
            {[
              {
                title: "Buyers and investors",
                description:
                  "Share what kind of property or investment opportunities interest you.",
              },
              {
                title: "Owners and sellers",
                description:
                  "Let us know if you are interested in presenting your property.",
              },
              {
                title: "Professionals and businesses",
                description:
                  "Tell us about the services or expertise you can offer.",
              },
            ].map((item) => (
              <div key={item.title} className="flex gap-3">
                <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e5eee2] text-sm font-bold text-[#426d49]">
                  ✓
                </span>

                <div>
                  <h3 className="font-semibold text-[#344b38]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-[#7b897d]">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 rounded-2xl border border-[#e0e8dc] bg-[#edf3e9] p-5">
            <p className="font-semibold text-[#344b38]">
              Want to understand what is coming next?
            </p>

            <p className="mt-2 text-sm leading-6 text-[#718074]">
              Explore the planned development stages of MagicProperty.
            </p>

            <Link
              to="/roadmap"
              className="mt-4 inline-flex items-center text-sm font-bold text-[#426d49] hover:text-[#263b2c]"
            >
              View our roadmap →
            </Link>
          </div>
        </div>

        {/* Registration form */}
        <div className="rounded-3xl border border-[#e1e8df] bg-white p-6 shadow-sm sm:p-9">
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-[#263b2c]">
              Your information
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#829084]">
              Fill in the details below. You do not need an account to
              register your interest.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {errors.general && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {errors.general}
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="full_name">
                  Full name *
                </label>
                <input
                  id="full_name"
                  name="full_name"
                  value={values.full_name}
                  onChange={update}
                  className={inputClass}
                  placeholder="Enter your full name"
                  required
                />
                {errors.full_name && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.full_name}
                  </p>
                )}
              </div>

              <div>
                <label className={labelClass} htmlFor="email">
                  Email address *
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  value={values.email}
                  onChange={update}
                  className={inputClass}
                  placeholder="you@example.com"
                  required
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.email}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="phone">
                  Phone number *
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  value={values.phone}
                  onChange={update}
                  className={inputClass}
                  placeholder="Enter your phone number"
                  required
                />
                {errors.phone && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.phone}
                  </p>
                )}
              </div>

              <div>
                <label className={labelClass} htmlFor="role">
                  I am interested as a *
                </label>
                <select
                  id="role"
                  name="role"
                  value={values.role}
                  onChange={update}
                  className={inputClass}
                  required
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role.charAt(0).toUpperCase() + role.slice(1)}
                    </option>
                  ))}
                </select>
                {errors.role && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.role}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="location">
                Preferred location
              </label>
              <input
                id="location"
                name="location"
                value={values.location}
                onChange={update}
                className={inputClass}
                placeholder="e.g. Kathmandu, Pokhara, Lalitpur"
              />
              {errors.location && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.location}
                </p>
              )}
            </div>

            <div>
              <label className={labelClass} htmlFor="message">
                Tell us more
              </label>
              <textarea
                id="message"
                name="message"
                rows={5}
                value={values.message}
                onChange={update}
                className={`${inputClass} resize-y`}
                placeholder="What are you looking for or how would you like to participate?"
              />
              {errors.message && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center rounded-xl bg-[#426d49] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#315638] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Submitting..." : "Submit Registration"}
            </button>

            <p className="text-center text-xs leading-6 text-[#929d93]">
              By submitting this form, you are expressing interest in
              MagicProperty. This does not create a user account.
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
