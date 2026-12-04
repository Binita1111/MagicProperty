
/**
 * The ONLY place the UI talks to the Django REST API (backend/docs/API.md).
 *
 * - VITE_API_URL defaults to "/api".
 * - JWT access + refresh tokens live in localStorage.
 * - An expired access token is refreshed once and the failed request is retried.
 * - Raw API payloads are converted into the card shapes documented in types.js.
 */
import { displayCode } from "./meta";
import { FEED_TYPES } from "./types";

export const API_URL = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");
export const PAGE_SIZE = 12;

// ------------------------------------------------------------------ token storage
const ACCESS = "mp_access";
const REFRESH = "mp_refresh";

const store = {
  get(k) {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      // Storage blocked.
    }
  },
  del(k) {
    try {
      window.localStorage.removeItem(k);
    } catch {
      // Storage blocked.
    }
  },
};

export const hasSession = () => !!(store.get(ACCESS) || store.get(REFRESH));

function saveTokens({ access, refresh }) {
  if (access) store.set(ACCESS, access);
  if (refresh) store.set(REFRESH, refresh);
}

export function clearTokens() {
  store.del(ACCESS);
  store.del(REFRESH);
}

const authListeners = new Set();

/** Called when the session can no longer be refreshed. */
export function onSessionLost(fn) {
  authListeners.add(fn);
  return () => authListeners.delete(fn);
}

// ------------------------------------------------------------------ http
function firstString(v) {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.length ? firstString(v[0]) : null;
  if (v && typeof v === "object") return firstString(Object.values(v)[0]);
  return v == null ? null : String(v);
}

function toApiError(status, body, statusText) {
  const fieldErrors = {};
  let message = null;

  if (Array.isArray(body)) {
    message = firstString(body);
  } else if (body && typeof body === "object") {
    for (const [k, v] of Object.entries(body)) {
      const s = firstString(v);
      if (!s) continue;

      if (k === "detail" || k === "non_field_errors") {
        message ??= s;
      } else {
        fieldErrors[k] = s;
      }
    }
  }

  if (status === 429) {
    message = "Too many requests — please wait a moment and try again.";
  }

  if (!message) {
    message = Object.keys(fieldErrors).length
      ? "Please fix the highlighted fields."
      : statusText || "Something went wrong";
  }

  return { status, fieldErrors, message };
}

let refreshing = null;

async function refreshAccess() {
  const refresh = store.get(REFRESH);
  if (!refresh) return false;

  refreshing ??= fetch(`${API_URL}/auth/token/refresh/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ refresh }),
  })
    .then(async (r) => {
      if (!r.ok) return false;
      saveTokens(await r.json());
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });

  return refreshing;
}

/** @returns parsed JSON, or null for 204 */
async function http(
  path,
  { method = "GET", json, form, params, auth = true } = {},
  retried = false
) {
  const qs = params
    ? "?" +
      new URLSearchParams(
        Object.entries(params).filter(
          ([, v]) => v !== undefined && v !== null && v !== ""
        )
      ).toString()
    : "";

  const access = auth ? store.get(ACCESS) : null;
  let res;

  try {
    res = await fetch(`${API_URL}${path}${qs === "?" ? "" : qs}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
      },
      body: json !== undefined ? JSON.stringify(json) : form,
    });
  } catch {
    throw {
      status: 0,
      fieldErrors: {},
      message:
        "Cannot reach the server. Check your connection and that the API is running.",
    };
  }

  if (res.status === 401 && auth && !retried && store.get(REFRESH)) {
    if (await refreshAccess()) {
      return http(path, { method, json, form, params, auth }, true);
    }

    clearTokens();
    authListeners.forEach((fn) => fn());
  }

  if (!res.ok) {
    let body = null;
    try {
      body = await res.json();
    } catch {
      // Response was not JSON.
    }
    throw toApiError(res.status, body, res.statusText);
  }

  return res.status === 204 ? null : res.json();
}

/** Follow `next` pages (max `pages`) and return one flat array. */
async function collect(path, params = {}, pages = 5) {
  const out = [];

  for (let page = 1; page <= pages; page++) {
    const r = await http(path, { params: { ...params, page } });
    out.push(...r.results);

    if (!r.next) break;
  }

  return out;
}

// ------------------------------------------------------------------ auth
export async function login(email, password) {
  const tokens = await http(
    "/auth/login/",
    {
      method: "POST",
      json: { email, password },
      auth: false,
    }
  );

  saveTokens(tokens);
}

export const register = (data) =>
  http("/auth/register/", {
    method: "POST",
    json: data,
    auth: false,
  });

export async function logout() {
  const refresh = store.get(REFRESH);

  try {
    if (refresh) {
      await http("/auth/logout/", {
        method: "POST",
        json: { refresh },
      });
    }
  } catch {
    // Already invalid.
  }

  clearTokens();
}

export const getMe = () => http("/auth/me/");

export const updateMe = (data) =>
  http("/auth/me/", {
    method: "PATCH",
    json: data,
  });

export const changePassword = (old_password, new_password) =>
  http("/auth/password/change/", {
    method: "POST",
    json: { old_password, new_password },
  });

export const forgotPassword = (email) =>
  http("/auth/password/reset/", {
    method: "POST",
    json: { email },
    auth: false,
  });

export const resetPassword = (data) =>
  http("/auth/password/reset/confirm/", {
    method: "POST",
    json: data,
    auth: false,
  });

// ------------------------------------------------------------------ categories (cached)
let catPromise = null;

/** All active categories: [{id, name, slug, kind}] */
export function getCategories() {
  catPromise ??= http("/categories/", { auth: false }).catch((e) => {
    catPromise = null;
    throw e;
  });

  return catPromise;
}

const catName = (cats, id) =>
  cats.find((c) => c.id === id)?.name ?? "Other";

// ------------------------------------------------------------------ adapters (API → card)
const num = (v) => (v == null || v === "" ? null : Number(v));
const label = (...parts) => parts.filter(Boolean).join(", ");
const base = (type, id) => ({
  type,
  id,
  code: displayCode(type, id),
});

/**
 * Django returns property images as objects:
 * { id, image, caption, is_primary }.
 *
 * Prefer the primary image, then fall back to the first available image.
 */
function getPropertyImages(records = []) {
  return records
    .filter((item) => item && typeof item === "object" && item.image)
    .sort((a, b) => Number(!!b.is_primary) - Number(!!a.is_primary));
}

export function toProperty(p) {
  const imageRecords = getPropertyImages(p.images ?? []);
  const images = imageRecords.map((item) => item.image);

  return {
    ...base("property", p.id),
    title: p.title,
    description: p.description ?? "",
    status: p.status,
    created_at: p.created_at,

    image_url: images[0] ?? null,
    images,

    category_id: p.category,
    property_type: p.category_name,

    price: num(p.price),
    location_label: label(p.municipality, p.district),
    district: p.district,
    municipality: p.municipality,
    ward: p.ward,
    address: p.address,

    land_area: num(p.land_area),
    area_unit: p.area_unit,
    building_area: num(p.building_area),

    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    features: p.features ?? [],
    ownership_type: p.ownership_type,

    latitude: num(p.latitude),
    longitude: num(p.longitude),

    owner: {
      id: p.seller,
      name: p.seller_name,
    },

    liked: !!p.is_favorite,
    rating_avg: p.rating_avg,
    review_count: p.review_count,
    rejection_reason: p.rejection_reason,
  };
}

export function toService(s) {
  return {
    ...base("service", s.id),
    title: s.title,
    description: s.description ?? "",
    status: s.is_active ? "active" : "inactive",
    created_at: s.created_at,

    image_url: null,
    category_id: s.category,
    category: s.category_name,

    price: num(s.price_from),
    currency: "NPR",

    provider: {
      id: s.provider,
      name: s.provider_name,
      user: s.provider_user,
      verified: !!s.provider_verified,
    },
  };
}

export function toProfessional(p, cats) {
  const names = (p.categories ?? []).map((id) => catName(cats, id));

  const listings = (p.listings ?? []).map((l) =>
    toService({
      ...l,
      provider: p.id,
      provider_name: p.display_name,
      provider_user: p.user,
      provider_verified: p.is_verified,
      category_name: l.category_name ?? catName(cats, l.category),
    })
  );

  const locations = p.locations ?? [];

  return {
    ...base("professional", p.id),

    title: p.display_name,
    status: "active",
    created_at: p.created_at,
    image_url: null,

    user: p.user,
    profession: names[0] ?? "Professional",
    categories: names,
    category_ids: p.categories ?? [],

    experience_yrs: p.experience_years,
    rating_avg: p.rating_avg ?? 0,
    rating_count: p.review_count ?? 0,

    is_verified: !!p.is_verified,
    bio: p.bio ?? "",
    qualifications: p.qualifications ?? "",

    skills: [
      ...new Set([...names.slice(1), ...listings.map((l) => l.title)]),
    ].slice(0, 8),

    locations,
    listings,

    location_label: locations.length
      ? [
          ...new Set(
            locations.map((l) => label(l.municipality, l.district))
          ),
        ].join(" · ")
      : null,
  };
}

// ------------------------------------------------------------------ feed
const ENDPOINT = {
  property: "/properties/",
  service: "/services/listings/",
  professional: "/services/providers/",
};

const SORT = {
  property: {
    new: "-created_at",
    price_asc: "price",
    price_desc: "-price",
  },
  service: {
    new: "-created_at",
    price_asc: "price_from",
    price_desc: "-price_from",
  },
  professional: {
    new: "-created_at",
    experience: "-experience_years",
  },
};

/**
 * Convert frontend filter values into the query parameters
 * expected by the Django filter classes.
 */
function paramsFor(type, { q, page, filters = {} }) {
  const f = filters;

  const common = {
    search: q,
    page,
    ordering: SORT[type][f.sort],
  };

  switch (type) {
    case "property":
      return {
        ...common,
        category: f.category,
        district: f.district,
        municipality: f.municipality,
        province: f.province,
        ownership_type: f.ownership_type,
        min_price: f.min_price,
        max_price: f.max_price,
        min_bedrooms: f.min_bedrooms ?? f.bedrooms,
        min_land_area: f.min_land_area,
        max_land_area: f.max_land_area,
      };

    case "service":
      return {
        ...common,
        category: f.category,
        district: f.district,
        max_price: f.max_price,
        provider: f.provider,
      };

    case "professional":
      return {
        ...common,
        category: f.category,
        district: f.district,
        municipality: f.municipality,
        min_experience: f.min_experience,
        verified: f.verified,
      };

    default:
      return common;
  }
}

async function fetchPage(type, opts, cats) {
  try {
    const r = await http(ENDPOINT[type], {
      params: paramsFor(type, opts),
    });

    const adapt =
      type === "property"
        ? toProperty
        : type === "service"
          ? toService
          : (x) => toProfessional(x, cats);

    return {
      count: r.count,
      next: r.next ? opts.page + 1 : null,
      results: r.results.map(adapt),
    };
  } catch (e) {
    if (e.status === 404 && opts.page > 1) {
      return {
        count: 0,
        next: null,
        results: [],
      };
    }

    throw e;
  }
}

/**
 * GET the feed.
 * type=null merges properties, services and professionals, newest first.
 */
export async function getFeed({
  type = null,
  q = "",
  page = 1,
  filters = {},
} = {}) {
  const cats = await getCategories().catch(() => []);

  if (type) {
    const r = await fetchPage(type, { q, page, filters }, cats);
    return { ...r, page };
  }

  // Pass the filters to every feed type.
  // Each type only uses the filter parameters it supports.
  const parts = await Promise.all(
    FEED_TYPES.map((t) =>
      fetchPage(t, { q, page, filters }, cats)
    )
  );

  const results = parts
    .flatMap((p) => p.results)
    .sort(
      (a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
    );

  return {
    count: parts.reduce((n, p) => n + p.count, 0),
    page,
    next: parts.some((p) => p.next) ? page + 1 : null,
    results,
  };
}

/** { all, property, service, professional } totals for a search term. */
export async function getCounts(q = "") {
  const counts = await Promise.all(
    FEED_TYPES.map((t) =>
      http(ENDPOINT[t], {
        params: {
          search: q,
          page: 1,
        },
      })
        .then((r) => r.count)
        .catch(() => 0)
    )
  );

  const out = Object.fromEntries(
    FEED_TYPES.map((t, i) => [t, counts[i]])
  );

  out.all = counts.reduce((a, b) => a + b, 0);

  return out;
}

/** One card, or null when it does not exist / is not visible to this viewer. */
export async function getItem(type, id) {
  if (!/^\d+$/.test(String(id))) return null;

  try {
    if (type === "property") {
      return toProperty(await http(`/properties/${id}/`));
    }

    if (type === "service") {
      return toService(await http(`/services/listings/${id}/`));
    }

    const [cats, p] = await Promise.all([
      getCategories().catch(() => []),
      http(`/services/providers/${id}/`),
    ]);

    return toProfessional(p, cats);
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

// ------------------------------------------------------------------ create
const clean = (o) =>
  Object.fromEntries(
    Object.entries(o).filter(
      ([, v]) => v !== "" && v !== undefined && v !== null
    )
  );

const list = (s) =>
  (s ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

/** Translate API field errors back to the form's field names. */
function remap(err, map) {
  if (err?.fieldErrors) {
    for (const [from, to] of Object.entries(map)) {
      if (from in err.fieldErrors) {
        err.fieldErrors[to] = err.fieldErrors[from];
        delete err.fieldErrors[from];
      }
    }
  }

  return err;
}

/** Seller → POST /properties/ then POST /properties/{id}/images/. */
export async function createProperty(v, photo) {
  const body = clean({
    title: v.title,
    category: num(v.category),
    price: v.price,
    description: v.description,

    district: v.district,
    municipality: v.municipality,
    ward: v.ward,
    address: v.address,

    bedrooms: v.bedrooms,
    bathrooms: v.bathrooms,

    land_area: v.land_area,
    area_unit: v.land_area ? v.area_unit : "",
    building_area: v.building_area,

    ownership_type: v.ownership_type,
    latitude: v.latitude,
    longitude: v.longitude,
    province: v.province,
  });

  const features = list(v.features);
  if (features.length) body.features = features;

  const created = await http("/properties/", {
    method: "POST",
    json: body,
  });

  let card = toProperty(created);
  let photoError = null;

  if (photo) {
    try {
      const fd = new FormData();
      fd.append("image", photo);
      fd.append("is_primary", "true");

      const uploadedImage = await http(
        `/properties/${created.id}/images/`,
        {
          method: "POST",
          form: fd,
        }
      );

      // Keep the same image-object structure used by the API serializer.
      const existingImages = created.images ?? [];
      const imageRecord =
        uploadedImage && typeof uploadedImage === "object"
          ? uploadedImage
          : null;

      const updatedProperty = {
        ...created,
        images: imageRecord
          ? [
              ...existingImages.filter(
                (item) => item.id !== imageRecord.id
              ),
              imageRecord,
            ]
          : existingImages,
      };

      card = toProperty(updatedProperty);
    } catch (e) {
      photoError = e.fieldErrors?.image || e.message;
    }
  }

  return { card, photoError };
}

/** Provider → POST /services/providers/ (one profile per account). */
export async function createProfessional(v) {
  const locations = v.district
    ? [
        {
          district: v.district,
          municipality: v.municipality ?? "",
        },
      ]
    : [];

  try {
    const p = await http("/services/providers/", {
      method: "POST",
      json: clean({
        display_name: v.display_name,
        experience_years: v.experience_years || 0,
        bio: v.bio,
        qualifications: v.qualifications,
        categories: v.category ? [Number(v.category)] : [],
        locations,
      }),
    });

    return toProfessional(
      p,
      await getCategories().catch(() => [])
    );
  } catch (e) {
    throw remap(e, {
      categories: "category",
      locations: "district",
    });
  }
}

/** Provider → POST /services/listings/ (needs a professional profile first). */
export async function createService(v) {
  const s = await http("/services/listings/", {
    method: "POST",
    json: clean({
      title: v.title,
      category: num(v.category),
      description: v.description,
      price_from: v.price,
    }),
  });

  return toService(s);
}

export function createListing(type, values, photo) {
  if (type === "property") {
    return createProperty(values, photo);
  }

  if (type === "service") {
    return createService(values).then((card) => ({ card }));
  }

  return createProfessional(values).then((card) => ({ card }));
}

// ------------------------------------------------------------------ owner actions
export const toggleFavorite = (card, on) =>
  http(`/properties/${card.id}/favorite/`, {
    method: on ? "POST" : "DELETE",
  });

export const getFavorites = () =>
  collect("/favorites/").then((xs) => xs.map(toProperty));

export const myProperties = () =>
  collect("/properties/", { mine: "true" }).then((xs) =>
    xs.map(toProperty)
  );

export const setPropertyStatus = (id, status) =>
  http(`/properties/${id}/set-status/`, {
    method: "POST",
    json: { status },
  }).then(toProperty);

export const deleteProperty = (id) =>
  http(`/properties/${id}/`, {
    method: "DELETE",
  });

export const myProvider = async () => {
  const [p] = (
    await http("/services/providers/", {
      params: { mine: "true" },
    })
  ).results;

  return p
    ? toProfessional(
        p,
        await getCategories().catch(() => [])
      )
    : null;
};

export const myListings = () =>
  collect("/services/listings/", { mine: "1" }).then((xs) =>
    xs.map(toService)
  );

export const setListingActive = (id, is_active) =>
  http(`/services/listings/${id}/`, {
    method: "PATCH",
    json: { is_active },
  }).then(toService);

// ------------------------------------------------------------------ inquiries & service requests
export const sendInquiry = (property, message, contact_phone) =>
  http("/inquiries/", {
    method: "POST",
    json: clean({
      property,
      message,
      contact_phone,
    }),
  });

export const getInquiries = (box) =>
  collect("/inquiries/", { box });

export const respondInquiry = (id, response) =>
  http(`/inquiries/${id}/respond/`, {
    method: "POST",
    json: { response },
  });

export const closeInquiry = (id) =>
  http(`/inquiries/${id}/close/`, {
    method: "POST",
  });

export const sendServiceRequest = (listing, message, district) =>
  http("/services/requests/", {
    method: "POST",
    json: clean({
      listing,
      message,
      district,
    }),
  });

export const getServiceRequests = () =>
  collect("/services/requests/");

export const setRequestStatus = (id, status) =>
  http(`/services/requests/${id}/set-status/`, {
    method: "POST",
    json: { status },
  });

// ------------------------------------------------------------------ reviews
/** target: {property: id} or {provider: id} */
export async function getReviews(target) {
  const r = await http("/reviews/", {
    params: {
      ...target,
      ordering: "-created_at",
    },
  });

  return r.results;
}

export const sendReview = (target, rating, comment) =>
  http("/reviews/", {
    method: "POST",
    json: clean({
      ...target,
      rating,
      comment,
    }),
  });

export const deleteReview = (id) =>
  http(`/reviews/${id}/`, {
    method: "DELETE",
  });

// ------------------------------------------------------------------ notifications
export const getNotifications = () =>
  http("/notifications/").then((r) => r.results);

export const getUnreadCount = () =>
  http("/notifications/unread-count/").then((r) => r.unread);

export const markNotificationRead = (id) =>
  http(`/notifications/${id}/read/`, {
    method: "POST",
  });

export const markAllNotificationsRead = () =>
  http("/notifications/read-all/", {
    method: "POST",
  });

// ------------------------------------------------------------------ admin moderation
export const pendingProperties = () =>
  collect("/properties/", {
    status: "pending",
  }).then((xs) => xs.map(toProperty));

export const approveProperty = (id) =>
  http(`/properties/${id}/approve/`, {
    method: "POST",
  });

export const rejectProperty = (id, reason) =>
  http(`/properties/${id}/reject/`, {
    method: "POST",
    json: { reason },
  });

export const unverifiedProviders = async () => {
  const [xs, cats] = await Promise.all([
    collect("/services/providers/", {
      verified: "false",
    }),
    getCategories().catch(() => []),
  ]);

  return xs.map((p) => toProfessional(p, cats));
};

export const verifyProvider = (id, verified = true) =>
  http(`/services/providers/${id}/verify/`, {
    method: "POST",
    json: { verified },
  });

// ------------------------------------------------------------------ public interest registration
/** Submit a visitor or member interest form. */
export const createInterestRegistration = (data) =>
  http("/interest/", {
    method: "POST",
    json: clean(data),
    auth: false,
  });

// ------------------------------------------------------------------ chatbot

/** Get all conversations belonging to the logged-in user. */
export const getConversations = () =>
  collect("/chatbot/conversations/");

/** Get one conversation with its saved messages. */
export const getConversation = (id) =>
  http(`/chatbot/conversations/${id}/`);

/** Create a new conversation. */
export const createConversation = () =>
  http("/chatbot/conversations/", {
    method: "POST",
  });

/** Send a message and receive the assistant's reply. */
export const sendChatMessage = (id, content) =>
  http(`/chatbot/conversations/${id}/messages/`, {
    method: "POST",
    json: { content },
  });

/** Delete a conversation. */
export const deleteConversation = (id) =>
  http(`/chatbot/conversations/${id}/`, {
    method: "DELETE",
  });
