type FieldConstraints = {
  value: string;
  type: string;
  required: boolean;
  minLength?: number;
};

export function textFieldError({
  value,
  type,
  required,
  minLength = 0,
}: FieldConstraints) {
  const text = type === "password" ? value : value.trim();
  if (required && !text) return "This field is required.";
  if (!text) return "";
  if (minLength > 0 && text.length < minLength)
    return `Enter at least ${minLength} characters.`;
  if (
    type === "tel" &&
    (!/^\+?[\d\s().-]+$/.test(text) ||
      text.replace(/\D/g, "").length < 5 ||
      text.replace(/\D/g, "").length > 15)
  )
    return "Enter a valid phone number with 5 to 15 digits.";
  return "";
}
