// Trims, caps the length and rejects non-text input such as objects and arrays.
export const cleanText = (value, maxLength = 200) =>
  typeof value === "string" || typeof value === "number"
    ? String(value).trim().slice(0, maxLength)
    : "";

export const isValidEmail = (value) =>
  typeof value === "string" &&
  value.length <= 254 &&
  /^[^\s@,;:<>()"]+@[^\s@,;:<>()"]+\.[^\s@,;:<>()".]+$/.test(value);
