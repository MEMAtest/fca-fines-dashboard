// Many stored rows hold breach_categories as a JSON string ('["AML"]') instead of a list.
// Always read the field through this before calling list methods on it.
export function parseBreachCategories(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter(
      (entry): entry is string => typeof entry === "string" && entry.length > 0,
    );
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (entry): entry is string =>
            typeof entry === "string" && entry.length > 0,
        );
      }
    } catch {
      return value ? [value] : [];
    }
  }

  return [];
}
