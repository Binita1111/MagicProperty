/**
 * Create-form fields per type. `name` matches the Django serializer field name (api.js translates the
 * few exceptions) so server-side validation errors land under the right input.
 * kind: "text" | "textarea" | "number" | "select"    half: render at half width on desktop
 */
const opts = (xs) => xs.map(([value, label]) => ({ value, label }));
const catOpts = (cats, ...kinds) => cats.filter((c) => kinds.includes(c.kind)).map((c) => ({ value: String(c.id), label: c.name }));

/** Offline fallback only. The real list (77 districts) comes from the backend via useLocations(). Names are districts, not cities. */
export const DISTRICT_SUGGESTIONS = ["Kathmandu", "Lalitpur", "Bhaktapur", "Kavrepalanchok", "Nuwakot", "Dhading", "Makwanpur", "Kaski", "Chitwan"];
const AREA_UNITS = opts([["aana", "Aana"], ["ropani", "Ropani"], ["sqft", "Sq. ft"], ["bigha", "Bigha"], ["kattha", "Kattha"], ["dhur", "Dhur"]]);

/** @param cats categories from getCategories() */
export function createFields(type, cats = [], districts = DISTRICT_SUGGESTIONS) {
  switch (type) {
    case "property":
      return [
        { name: "title", label: "Title", kind: "text", required: true, placeholder: "e.g. Sunrise House Imadol" },
        { name: "category", label: "Property type", kind: "select", required: true, options: catOpts(cats, "property_type"), half: true },
        { name: "price", label: "Price (NPR)", kind: "number", required: true, min: 0, step: 1000, half: true },
        { name: "district", label: "District", kind: "text", required: true, list: districts, placeholder: "Lalitpur", half: true },
        { name: "municipality", label: "Area / municipality", kind: "text", required: true, placeholder: "e.g. Imadol", half: true },
        { name: "ward", label: "Ward no.", kind: "number", min: 1, max: 35, half: true },
        { name: "address", label: "Street / landmark", kind: "text", half: true },
        { name: "bedrooms", label: "Bedrooms", kind: "number", min: 0, max: 50, half: true },
        { name: "bathrooms", label: "Bathrooms", kind: "number", min: 0, max: 50, half: true },
        { name: "land_area", label: "Land area", kind: "number", min: 0, step: 0.001, half: true },
        { name: "area_unit", label: "Area unit", kind: "select", options: AREA_UNITS, half: true, defaultValue: "aana" },
        { name: "building_area", label: "Built-up area (sq. ft)", kind: "number", min: 0, half: true },
        { name: "ownership_type", label: "Ownership", kind: "select", half: true, defaultValue: "private",
          options: opts([["private", "Private (Raikar)"], ["guthi", "Guthi"], ["other", "Other"]]) },
        { name: "latitude", label: "Latitude", kind: "number", step: 0.0001, min: -90, max: 90, half: true, placeholder: "27.6620" },
        { name: "longitude", label: "Longitude", kind: "number", step: 0.0001, min: -180, max: 180, half: true, placeholder: "85.3420" },
        { name: "features", label: "Features (comma separated)", kind: "text", placeholder: "parking, garden, road access" },
        { name: "description", label: "Description", kind: "textarea", placeholder: "Road access, facing, floors, facilities…" },
      ];
    case "service":
      return [
        { name: "title", label: "Service name", kind: "text", required: true, placeholder: "e.g. Waterproofing" },
        { name: "category", label: "Category", kind: "select", required: true, options: catOpts(cats, "provider_type", "material"), half: true },
        { name: "price", label: "Starting price (NPR)", kind: "number", min: 0, step: 100, half: true },
        { name: "description", label: "Description", kind: "textarea", required: true },
      ];
    default: // professional
      return [
        { name: "display_name", label: "Display name", kind: "text", required: true, placeholder: "e.g. Sita Shrestha" },
        { name: "category", label: "Profession", kind: "select", required: true, options: catOpts(cats, "provider_type"), half: true },
        { name: "experience_years", label: "Experience (years)", kind: "number", required: true, min: 0, max: 60, half: true },
        { name: "district", label: "Service district", kind: "text", list: districts, half: true },
        { name: "municipality", label: "Area / municipality", kind: "text", half: true },
        { name: "qualifications", label: "Qualifications", kind: "textarea", placeholder: "Degrees, licences, certifications" },
        { name: "bio", label: "About you", kind: "textarea" },
      ];
  }
}

export const PHOTO_RULES = {
  types: ["image/jpeg", "image/png", "image/webp"], // what the backend accepts (jpg, png, webp)
  maxBytes: 5 * 1024 * 1024,
  label: "JPG, PNG or WEBP · max 5 MB",
};

export function validate(fields, values) {
  const errors = {};
  for (const f of fields) {
    const v = String(values[f.name] ?? "").trim();
    if (f.required && !v) { errors[f.name] = `${f.label} is required`; continue; }
    if (!v) continue;
    if (f.kind === "number") {
      const n = Number(v);
      if (Number.isNaN(n)) errors[f.name] = "Must be a number";
      else if (f.min !== undefined && n < f.min) errors[f.name] = `Must be ≥ ${f.min}`;
      else if (f.max !== undefined && n > f.max) errors[f.name] = `Must be ≤ ${f.max}`;
    }
  }
  return errors;
}

export function validatePhoto(file) {
  if (!PHOTO_RULES.types.includes(file.type)) return "Only JPG, PNG or WEBP images are allowed";
  if (file.size > PHOTO_RULES.maxBytes) return "Image must be 5 MB or smaller";
  return null;
}
