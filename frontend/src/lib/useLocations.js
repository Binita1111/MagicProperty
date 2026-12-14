import { useEffect, useMemo, useState } from "react";
import { getLocations } from "./api";
import { DISTRICT_SUGGESTIONS } from "./fields";

/**
 * District and municipality suggestions from the backend (/api/locations/).
 * If the API cannot be reached the forms still work with a short built-in list and free-text entry, and `fromBackend` is false.
 */
export function useLocations() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    getLocations().then((d) => live && setData(d)).catch(() => live && setData(false));
    return () => { live = false; };
  }, []);
  return useMemo(() => {
    if (!data) return { districts: DISTRICT_SUGGESTIONS, municipalitiesFor: () => [], fromBackend: false, loading: data === null };
    const byDistrict = {};
    for (const m of data.municipalities) (byDistrict[m.district.toLowerCase()] ??= []).push(m.name);
    return {
      districts: data.districts.map((d) => d.name),
      municipalitiesFor: (district) => byDistrict[String(district ?? "").trim().toLowerCase()] ?? [],
      fromBackend: true,
      loading: false,
    };
  }, [data]);
}
