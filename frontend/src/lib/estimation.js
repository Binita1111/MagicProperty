/** Choice lists that mirror backend/apps/estimation/models.py (the API validates them again). */
export const BUILDING_TYPES = [
  ["residential", "Residential house"],
  ["apartment", "Apartment building"],
  ["commercial", "Commercial building"],
  ["industrial", "Industrial building"],
];
export const QUALITIES = [["basic", "Basic"], ["standard", "Standard"], ["premium", "Premium"]];
export const COST_CATEGORIES = [
  ["materials", "Materials"], ["labor", "Labor"], ["foundation", "Foundation"], ["structure", "Structure"],
  ["electrical", "Electrical"], ["plumbing", "Plumbing"], ["finishing", "Finishing"],
  ["doors_windows", "Doors and windows"], ["external_works", "External works"],
];
export const BASES = [
  ["per_sqft_builtup", "NPR per sq ft of built-up area"],
  ["per_sqft_footprint", "NPR per sq ft of footprint"],
  ["per_floor", "NPR per floor"],
  ["lump_sum", "NPR lump sum"],
  ["user_entered", "Entered by you"],
];
export const labelOf = (list, value) => list.find(([v]) => v === value)?.[1] ?? value;
