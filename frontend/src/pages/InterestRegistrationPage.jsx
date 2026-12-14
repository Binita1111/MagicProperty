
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

const INITIAL_VALUES = {
  full_name: "",
  email: "",
  phone: "",
  role: "buyer",
  location: "",
  message: "",
};

const headingFont = "font-['Playfair_Display',Georgia,serif]";

export default function InterestRegistrationPage() {
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [formError, setFormError] = useState("");

  useSeo({
    title: "Register Your Interest",
    description:
      "Register your interest in MagicProperty and stay connected with the platform.",
    path: "/register-interest",
  });

  const handleChange = (event) => {
    const { name, value } = event.target;

    setValues((previous) => ({
      ...previous,
      [name]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [name]: "",
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setSubmitting(true);
    setErrors({});
    setFormError("");

    try {
      await createInterestRegistration(values);
      setSuccess(true);
    } catch (error) {
      setErrors(error.fieldErrors || error.errors || {});
      setFormError(
        error.message || "Unable to submit your registration. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full border border-[#dfe6dc] bg-white px-4 py-3 text-sm text-[#26342c] outline-none transition placeholder:text-[#9aa49c] focus:border-[#315b45] focus:ring-2 focus:ring-[#315b45]/10 dark:border-[#34443a] dark:bg-[#19251e] dark:text-[#e7eee8]";

  const labelClass =
    "mb-2 block text-xs font-semibold text-[#526258] dark:text-[#b7c6ba]";

  return (
    <main className="min-h-screen bg-[#faf9f4] text-[#26342c] dark:bg-[#111b17] dark:text-[#e7eee8]">
      {/* Hero */}
      <section className="bg-[#315b45] px-5 py-20 text-white sm:py-24">
     
        <div className="mx-auto max-w-6xl">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-[#dce8d9]">
            MAGICPROPERTY / GET INVOLVED
          </p>

          <h1
            className={`${headingFont} max-w-3xl text-4xl font-semibold leading-tight sm:text-5xl`}
          >
            Register your interest
          </h1>

          <p className="mt-5 max-w-2xl text-sm leading-7 text-[#d3ddd6] sm:text-base">
            Tell us a little about yourself and how you would like to be
            involved with MagicProperty.
          </p>
        </div>
      </section>

      {/* Registration content */}
      <section className="px-5 py-12 sm:py-16">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          {/* Information */}
          <div className="lg:pt-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#52745c] dark:text-[#a6c3aa]">
              JOIN THE COMMUNITY
            </p>

            <h2
              className={`${headingFont} mt-4 text-3xl font-semibold leading-tight sm:text-4xl`}
            >
              Be part of the MagicProperty journey.
            </h2>

            <p className="mt-5 max-w-md text-sm leading-7 text-[#68766c] dark:text-[#aab8ad]">
              Whether you are looking to buy, sell, invest, or provide
              professional services, we welcome your interest.
            </p>

            <div className="mt-9 border-t border-[#dfe6dc] pt-6 dark:border-[#34443a]">
              <p className="text-sm font-semibold">What happens next?</p>

              <p className="mt-2 max-w-md text-sm leading-7 text-[#68766c] dark:text-[#aab8ad]">
                Submit your details through the form. Your registration will
                help us understand the people and professionals interested
                in the platform.
              </p>
            </div>

            <Link
              to="/roadmap"
              className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-[#315b45] transition hover:text-[#244735] dark:text-[#a6c3aa]"
            >
              View our roadmap <span aria-hidden="true">↗</span>
            </Link>
          </div>

          {/* Form */}
          <div className="border border-[#e3e8df] bg-white p-5 dark:border-[#34443a] dark:bg-[#19251e] sm:p-8">
            {success ? (
              <div className="py-10">
                <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#e8efe7] text-xl text-[#315b45] dark:bg-[#263e31] dark:text-[#b8d6bd]">
                  ✓
                </div>

                <h2
                  className={`${headingFont} text-3xl font-semibold`}
                >
                  Thank you for your interest.
                </h2>

                <p className="mt-4 max-w-md text-sm leading-7 text-[#68766c] dark:text-[#aab8ad]">
                  Your registration has been submitted successfully.
                  Thank you for connecting with MagicProperty.
                </p>

                <Link
                  to="/"
                  className="mt-7 inline-flex items-center gap-2 bg-[#315b45] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#244735]"
                >
                  Back to home <span aria-hidden="true">↗</span>
                </Link>
              </div>
            ) : (
              <>
                <div className="mb-7">
                  <h2
                    className={`${headingFont} text-2xl font-semibold`}
                  >
                    Your details
                  </h2>

                  <p className="mt-2 text-sm text-[#758178] dark:text-[#aab8ad]">
                    Complete the form below to register your interest.
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                  {formError && (
                    <p
                      role="alert"
                      className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
                    >
                      {formError}
                    </p>
                  )}

                  <div>
                    <label htmlFor="full_name" className={labelClass}>
                      Full name *
                    </label>

                    <input
                      id="full_name"
                      name="full_name"
                      value={values.full_name}
                      onChange={handleChange}
                      required
                      className={inputClass}
                      placeholder="Enter your full name"
                    />

                    {errors.full_name && (
                      <p className="mt-1 text-xs text-red-600">
                        {errors.full_name}
                      </p>
                    )}
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="email" className={labelClass}>
                        Email address *
                      </label>

                      <input
                        id="email"
                        name="email"
                        type="email"
                        value={values.email}
                        onChange={handleChange}
                        required
                        className={inputClass}
                        placeholder="you@example.com"
                      />

                      {errors.email && (
                        <p className="mt-1 text-xs text-red-600">
                          {errors.email}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="phone" className={labelClass}>
                        Phone number
                      </label>

                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        value={values.phone}
                        onChange={handleChange}
                        className={inputClass}
                        placeholder="Your phone number"
                      />

                      {errors.phone && (
                        <p className="mt-1 text-xs text-red-600">
                          {errors.phone}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="role" className={labelClass}>
                        I am interested as *
                      </label>

                      <select
                        id="role"
                        name="role"
                        value={values.role}
                        onChange={handleChange}
                        required
                        className={inputClass}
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

                    <div>
                      <label htmlFor="location" className={labelClass}>
                        Location
                      </label>

                      <input
                        id="location"
                        name="location"
                        value={values.location}
                        onChange={handleChange}
                        className={inputClass}
                        placeholder="City or district"
                      />

                      {errors.location && (
                        <p className="mt-1 text-xs text-red-600">
                          {errors.location}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="message" className={labelClass}>
                      Message (optional)
                    </label>

                    <textarea
                      id="message"
                      name="message"
                      value={values.message}
                      onChange={handleChange}
                      rows={4}
                      className={`${inputClass} resize-y`}
                      placeholder="Tell us what you are interested in..."
                    />

                    {errors.message && (
                      <p className="mt-1 text-xs text-red-600">
                        {errors.message}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 bg-[#315b45] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#244735] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    {submitting ? "Submitting..." : "Submit registration"}
                    {!submitting && <span aria-hidden="true">↗</span>}
                  </button>

                  <p className="text-xs leading-5 text-[#89948b] dark:text-[#91a196]">
                    By submitting this form, you are sharing your details
                    with MagicProperty for interest registration.
                  </p>
                </form>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
