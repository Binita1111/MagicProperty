
import { FEED_TYPES } from "../lib/types";
import { TYPE_META, initials } from "../lib/meta";
import { useAuth } from "./AuthProvider";
import { useUI } from "./UIProvider";

export default function Composer() {
  const { openCreate } = useUI();
  const { user, provider, canPostProperty, canPostService } = useAuth();

  if (!user || (!canPostProperty && !canPostService)) return null;

  const name =
    `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
    user.name ||
    user.username ||
    user.email;

  const availableTypes = FEED_TYPES.filter((type) => {
    if (type === "property") {
      return canPostProperty;
    }

    if (type === "professional") {
      return canPostService && !provider;
    }

    if (type === "service") {
      return canPostService && !!provider;
    }

    return false;
  });

  if (!availableTypes.length) return null;

  return (
    <section aria-label="Create a listing" className="card p-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand"
        >
          {initials(name)}
        </span>

        <button
          type="button"
          onClick={() => openCreate(availableTypes[0])}
          className="h-10 flex-1 cursor-pointer rounded-full bg-canvas px-4 text-left text-sm text-muted hover:bg-[#ebe8e2]"
        >
          {availableTypes.length === 1
            ? `Create a ${TYPE_META[availableTypes[0]].label.toLowerCase()} listing`
            : "What would you like to add?"}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-1 border-t border-line pt-3">
        {availableTypes.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => openCreate(type)}
            className="btn btn-ghost px-3 py-1.5 text-[13px]"
          >
            <span aria-hidden="true">{TYPE_META[type].emoji}</span>{" "}
            {TYPE_META[type].label}
          </button>
        ))}
      </div>
    </section>
  );
}
