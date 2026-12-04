/**
 * Card shapes the UI works with. api.js converts the Django REST responses into these,
 * so components never touch raw API payloads.
 *
 * Every card: { type, id, code, title, status, created_at, image_url }
 *   code     display code built from the id: P012, S004, PR002 (the URL uses the numeric id)
 *   status   property: pending|approved|rejected|sold|inactive · service: active|inactive · professional: active
 *
 * property:     description, property_type, category_id, price|null, location_label, district, municipality,
 *               ward, address, land_area, area_unit, building_area, bedrooms, bathrooms, features[],
 *               ownership_type, latitude, longitude, owner {id,name}, liked, rating_avg, review_count,
 *               rejection_reason, images[]
 * service:      description, category, category_id, price|null, currency, provider {id,name,user,verified}
 * professional: user, profession, categories[], category_ids[], experience_yrs, rating_avg, rating_count,
 *               is_verified, skills[], bio, qualifications, locations[], location_label|null, listings[]
 *
 * Feed response: { count, page, next, results, counts: {all, property, service, professional} }
 * Errors thrown by api.js: { status, fieldErrors, message }
 */
export const FEED_TYPES = ["property", "service", "professional"];
