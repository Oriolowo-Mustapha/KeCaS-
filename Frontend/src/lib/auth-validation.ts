export const COMMON_PASSWORDS: readonly string[] = [
  "password",
  "password1",
  "password123",
  "1234567890",
  "123456789",
  "qwertyuiop",
  "qwerty123",
  "abc123456",
  "iloveyou1",
  "admin12345",
  "letmein123",
  "welcome123",
  "monkey12345",
  "football10",
  "princess1",
  "kecas",
  "kecas12345",
  "funaab12345",
  "funaab2026",
];

export type SignUpField =
  | "fullName"
  | "email"
  | "phone"
  | "password"
  | "confirmPassword";

export interface PasswordChecks {
  minLength: boolean;
  hasLetter: boolean;
  hasDigit: boolean;
  notCommon: boolean;
  valid: boolean;
}

export function evaluatePassword(password: string): PasswordChecks {
  const minLength = password.length >= 10;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const normalized = password.trim().toLowerCase();
  const notCommon = normalized.length === 0 || !COMMON_PASSWORDS.includes(normalized);

  return {
    minLength,
    hasLetter,
    hasDigit,
    notCommon,
    valid: minLength && hasLetter && hasDigit && notCommon,
  };
}

export function takePasswordResetToken(url: URL): string | null {
  const fragment = new URLSearchParams(url.hash.slice(1));
  const token = fragment.get("token") || url.searchParams.get("token");
  if (fragment.has("token")) {
    fragment.delete("token");
    url.hash = fragment.toString();
  }
  if (url.searchParams.has("token")) {
    url.searchParams.delete("token");
  }
  return token || null;
}

export function validateSignUpInput(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}): {
  valid: boolean;
  errors: Partial<Record<SignUpField, string>>;
} {
  const errors: Partial<Record<SignUpField, string>> = {};

  const fullName = input.fullName.trim();
  if (!fullName) {
    errors.fullName = "Full name is required.";
  } else if (fullName.length > 120) {
    errors.fullName = "Full name may not exceed 120 characters.";
  }

  const email = input.email.trim();
  if (!email) {
    errors.email = "Email address is required.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  const phone = input.phone.trim();
  if (phone.length > 20) {
    errors.phone = "Phone number may not exceed 20 characters.";
  }

  const checks = evaluatePassword(input.password);
  if (!input.password) {
    errors.password = "Password is required.";
  } else if (!checks.minLength) {
    errors.password = "Password must be at least 10 characters.";
  } else if (!checks.hasLetter) {
    errors.password = "The password must contain at least one letter.";
  } else if (!checks.hasDigit) {
    errors.password = "The password must contain at least one digit.";
  } else if (!checks.notCommon) {
    errors.password = "The password is too common. Choose something harder to guess.";
  }

  if (!input.confirmPassword) {
    errors.confirmPassword = "Confirm your password.";
  } else if (input.password !== input.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

const STAFF_ROLES = ["ADMIN", "MANAGER", "OPERATOR", "DRIVER"];
const OPERATIONS_ROLES = ["ADMIN", "MANAGER", "OPERATOR"];

export function isStaffRole(roles: readonly string[]): boolean {
  return roles.some((role) => STAFF_ROLES.includes(role.toUpperCase()));
}

export function isOperationsStaff(roles: readonly string[]): boolean {
  return roles.some((role) => OPERATIONS_ROLES.includes(role.toUpperCase()));
}

export function dashboardPathFor(roles: readonly string[]): string {
  if (isOperationsStaff(roles)) {
    return "/app";
  }
  if (roles.some((role) => role.toUpperCase() === "DRIVER")) {
    return "/app/driver";
  }
  return "/book";
}

export function postAuthPath(
  roles: readonly string[],
  route?: string,
  seats?: string,
): string {
  if (isStaffRole(roles)) {
    return dashboardPathFor(roles);
  }

  const params = new URLSearchParams();
  if (route) params.set("route", route);
  if (seats) params.set("seats", seats);
  const qs = params.toString();

  return qs ? `/book?${qs}` : "/book";
}
