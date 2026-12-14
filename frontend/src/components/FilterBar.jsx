
import { useEffect, useState } from "react";
import { getCategories } from "../lib/api";
import { useLocations } from "../lib/useLocations";

/**
 * Filter keys per tab.
 * Values are stored in the URL so filtered results can be shared.
 */
export const FILTER_KEYS = {
  property: [
    "category",
    "district",
    "min_price",
    "max_price",
    "min_bedrooms",
    "sort",
  ],
  service: ["category", "district", "max_price", "sort"],
  professional: [
    "category",
    "district",
    "min_experience",
    "verified",
    "sort",
  ],
};

const SORTS = {
  property: [
    ["new", "Newest"],
    ["price_asc", "Price: low to high"],
    ["price_desc", "Price: high to low"],
  ],
  service: [
    ["new", "Newest"],
    ["price_asc", "Price: low to high"],
    ["price_desc", "Price: high to low"],
  ],
  professional: [
    ["new", "Newest"],
    ["experience", "Most experienced"],
  ],
};

const CAT_KINDS = {
  property: ["property_type"],
  service: ["provider_type", "material"],
  professional: ["provider_type"],
};

export function filtersFromParams(type, params) {
  if (!type || !FILTER_KEYS[type]) return {};

  return Object.fromEntries(
    FILTER_KEYS[type]
      .map((key) => [key, params.get(key) ?? ""])
      .filter(([, value]) => value)
  );
}

export default function FilterBar({ type, filters = {}, onApply }) {
  const { districts } = useLocations();
  const [draft, setDraft] = useState(filters);
  const [cats, setCats] = useState([]);

  useEffect(() => {
    setDraft(filters);
  }, [filters]);

  useEffect(() => {
    let active = true;

    getCategories()
      .then((data) => {
        if (active) setCats(data);
      })
      .catch(() => {
        if (active) setCats([]);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!FILTER_KEYS[type]) return null;

  const keys = FILTER_KEYS[type];

  const set = (key) => (event) => {
    setDraft((current) => ({
      ...current,
      [key]: event.target.value,
    }));
  };

  const field =
    "input !py-2 !text-sm !rounded-lg !border-gray-200 focus:!border-emerald-600";

  const apply = (event) => {
    event.preventDefault();

    const cleanedFilters = Object.fromEntries(
      Object.entries(draft).filter(
        ([, value]) => value !== "" && value !== null && value !== undefined
      )
    );

    onApply(cleanedFilters);
  };

  const reset = () => {
    const clearedFilters = {};
    setDraft(clearedFilters);
    onApply(clearedFilters);
  };

  return (
    <form
      onSubmit={apply}
      className="card flex flex-wrap items-end gap-3 rounded-xl p-4"
      aria-label="Explore filters"
    >
      {keys.includes("category") && (
        <label className="min-w-36 flex-1">
          <span className="label">
            {type === "property" ? "Property type" : "Category"}
          </span>

          <select
            className={field}
            value={draft.category ?? ""}
            onChange={set("category")}
          >
            <option value="">All categories</option>

            {cats
              .filter((category) =>
                CAT_KINDS[type].includes(category.kind)
              )
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </select>
        </label>
      )}

      {keys.includes("district") && (
        <label className="min-w-36 flex-1">
          <span className="label">District</span>

          <input
            className={field}
            list="district-suggestions"
            value={draft.district ?? ""}
            onChange={set("district")}
            placeholder="All districts"
          />

          <datalist id="district-suggestions">
            {districts.map((district) => (
              <option key={district} value={district} />
            ))}
          </datalist>
        </label>
      )}

      {keys.includes("min_price") && (
        <label className="w-32">
          <span className="label">Minimum price</span>

          <input
            className={field}
            type="number"
            min="0"
            value={draft.min_price ?? ""}
            onChange={set("min_price")}
            placeholder="NPR"
          />
        </label>
      )}

      {keys.includes("max_price") && (
        <label className="w-32">
          <span className="label">Maximum price</span>

          <input
            className={field}
            type="number"
            min="0"
            value={draft.max_price ?? ""}
            onChange={set("max_price")}
            placeholder="NPR"
          />
        </label>
      )}

      {keys.includes("min_bedrooms") && (
        <label className="w-28">
          <span className="label">Bedrooms ≥</span>

          <input
            className={field}
            type="number"
            min="0"
            max="20"
            value={draft.min_bedrooms ?? ""}
            onChange={set("min_bedrooms")}
            placeholder="Any"
          />
        </label>
      )}

      {keys.includes("min_experience") && (
        <label className="w-32">
          <span className="label">Experience ≥</span>

          <input
            className={field}
            type="number"
            min="0"
            max="60"
            value={draft.min_experience ?? ""}
            onChange={set("min_experience")}
            placeholder="Years"
          />
        </label>
      )}

      {keys.includes("verified") && (
        <label className="flex items-center gap-2 pb-2 text-sm font-medium text-gray-700">
          <input
            type="checkbox"
            checked={draft.verified === "true"}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                verified: event.target.checked ? "true" : "",
              }))
            }
            className="h-4 w-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
          />

          Verified only
        </label>
      )}

      <label className="min-w-36">
        <span className="label">Sort by</span>

        <select
          className={field}
          value={draft.sort ?? "new"}
          onChange={set("sort")}
        >
          {SORTS[type].map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <div className="flex gap-2 pb-0.5">
        <button type="submit" className="btn btn-primary">
          Apply filters
        </button>

        {Object.keys(filters).length > 0 && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={reset}
          >
            Reset
          </button>
        )}
      </div>
    </form>
  );
}
