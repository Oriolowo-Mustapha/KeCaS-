import assert from "node:assert/strict";
import test from "node:test";
import {
  dashboardPathFor,
  evaluatePassword,
  isOperationsStaff,
  isStaffRole,
  postAuthPath,
  takePasswordResetToken,
  validateSignUpInput,
} from "../src/lib/auth-validation.ts";

test("evaluatePassword checks length, letters, digits, and blocklist", () => {
  assert.deepEqual(evaluatePassword("Abcd123456"), {
    minLength: true,
    hasLetter: true,
    hasDigit: true,
    notCommon: true,
    valid: true,
  });

  assert.equal(evaluatePassword("Short1").valid, false);
  assert.equal(evaluatePassword("OnlyLettersHere").valid, false);
  assert.equal(evaluatePassword("123456789012").valid, false);
  assert.equal(evaluatePassword("funaab12345").notCommon, false);
  assert.equal(evaluatePassword("funaab12345").valid, false);
});

test("validateSignUpInput validates all fields and confirmation match", () => {
  const ok = validateSignUpInput({
    fullName: "Adebayo Oluwaseun",
    email: "adebayo@funaab.edu.ng",
    phone: "08031234567",
    password: "CampusRide2026",
    confirmPassword: "CampusRide2026",
  });
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.errors, {});

  const bad = validateSignUpInput({
    fullName: "   ",
    email: "not-an-email",
    phone: "012345678901234567890",
    password: "weak",
    confirmPassword: "different",
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.fullName);
  assert.ok(bad.errors.email);
  assert.ok(bad.errors.phone);
  assert.ok(bad.errors.password);
  assert.ok(bad.errors.confirmPassword);
});

test("postAuthPath separates passenger, driver, and operations dashboards", () => {
  assert.equal(postAuthPath(["PASSENGER"]), "/book");
  assert.equal(postAuthPath(["PASSENGER"], "KEKE-01", "2"), "/book?route=KEKE-01&seats=2");
  assert.equal(postAuthPath(["DRIVER"]), "/app/driver");
  assert.equal(postAuthPath(["OPERATOR"]), "/app");
  assert.equal(postAuthPath(["MANAGER"]), "/app");
  assert.equal(postAuthPath(["ADMIN"]), "/app");
  assert.equal(postAuthPath(["ADMIN"], "CAB-02", "1"), "/app");
});

test("dashboardPathFor and role helpers classify staff vs passenger", () => {
  assert.equal(isStaffRole(["PASSENGER"]), false);
  assert.equal(isStaffRole(["DRIVER"]), true);
  assert.equal(isOperationsStaff(["DRIVER"]), false);
  assert.equal(isOperationsStaff(["OPERATOR"]), true);
  assert.equal(dashboardPathFor(["PASSENGER"]), "/book");
  assert.equal(dashboardPathFor(["DRIVER"]), "/app/driver");
  assert.equal(dashboardPathFor(["MANAGER"]), "/app");
});

test("password reset fragments keep the token out of the query and are scrubbed after reading", () => {
  const url = new URL("https://kecas.example/reset-password#token=one%2B%2F%3F");
  assert.equal(url.search, "");
  assert.equal(takePasswordResetToken(url), "one+/?");
  assert.equal(url.href, "https://kecas.example/reset-password");
  assert.equal(takePasswordResetToken(url), null);
});

test("legacy reset links still work while all token parameters are scrubbed", () => {
  const url = new URL("https://kecas.example/reset-password?token=legacy&token=duplicate&lang=en#help");
  assert.equal(takePasswordResetToken(url), "legacy");
  assert.equal(url.href, "https://kecas.example/reset-password?lang=en#help");
});
