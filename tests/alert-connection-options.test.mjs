import assert from "node:assert/strict";
import test from "node:test";

import { alertConnectionOptions } from "../.github/scripts/alert-connection-options.mjs";

test("verified TLS stays on and URL SSL overrides are removed", () => {
  const options = alertConnectionOptions(
    "postgresql://example.invalid/neondb?sslmode=disable&ssl=0&uselibpqcompat=true",
  );

  assert.equal(options.ssl.rejectUnauthorized, true);
  assert.equal(options.connectionString.includes("sslmode"), false);
  assert.equal(options.connectionString.includes("ssl="), false);
  assert.equal(options.connectionString.includes("uselibpqcompat"), false);
});

test("rejectUnauthorized false is never returned", () => {
  const options = alertConnectionOptions("postgres://example.invalid/neondb");
  assert.notEqual(options.ssl.rejectUnauthorized, false);
  assert.equal(options.ssl.rejectUnauthorized, true);
});

test("a non-postgres URL is rejected", () => {
  assert.throws(() => alertConnectionOptions("https://example.invalid/neondb"));
});
