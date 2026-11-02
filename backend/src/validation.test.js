import test from "node:test";
import assert from "node:assert/strict";
import {
  adminUserUpdateSchema,
  billingPlanSchema,
  communityCommentSchema,
  communityPostSchema,
  contentSchema,
  parseBody,
  resetPasswordSchema,
  signupSchema,
} from "./validation.js";

test("signup validates and normalizes user input", () => {
  const result = parseBody(signupSchema, {
    name: "  Alex Learner ",
    email: "ALEX@example.com",
    password: "a-secure-password",
  });
  assert.deepEqual(result, {
    name: "Alex Learner",
    email: "alex@example.com",
    password: "a-secure-password",
  });
});

test("signup rejects passwords shorter than twelve characters", () => {
  assert.throws(
    () => parseBody(signupSchema, { name: "Alex", email: "alex@example.com", password: "shortpass" }),
    (error) => error.status === 400 && error.code === "VALIDATION_ERROR",
  );
});

test("content accepts a structured record and rejects unsafe slugs", () => {
  const item = parseBody(contentSchema, {
    slug: "course-101",
    title: "Course 101",
    data: { duration: "3 hours" },
    published: true,
    accessLevel: "premium",
  });
  assert.equal(item.slug, "course-101");
  assert.equal(item.accessLevel, "premium");
  assert.throws(
    () => parseBody(contentSchema, { slug: "../private", title: "Bad", data: {} }),
    (error) => error.status === 400,
  );
  assert.throws(
    () => parseBody(contentSchema, { slug: "course-101", title: "Bad", accessLevel: "paid" }),
    (error) => error.status === 400,
  );
});

test("password reset codes must be exactly six digits", () => {
  assert.throws(
    () => parseBody(resetPasswordSchema, {
      email: "alex@example.com",
      otp: "12345x",
      password: "a-secure-password",
    }),
    (error) => error.status === 400,
  );
});

test("community posts validate their kind-specific fields and trim text", () => {
  assert.deepEqual(parseBody(communityPostSchema, {
    kind: "question",
    title: "  How do joins work? ",
    body: "  I need help understanding SQL joins. ",
  }), {
    kind: "question",
    title: "How do joins work?",
    body: "I need help understanding SQL joins.",
    course: "",
  });
  assert.throws(
    () => parseBody(communityPostSchema, { kind: "message", body: "Hello" }),
    (error) => error.status === 400,
  );
});

test("admin user updates require a valid role or name", () => {
  assert.deepEqual(parseBody(adminUserUpdateSchema, { role: "admin" }), { role: "admin" });
  assert.throws(() => parseBody(adminUserUpdateSchema, {}), (error) => error.status === 400);
  assert.throws(() => parseBody(adminUserUpdateSchema, { role: "owner" }), (error) => error.status === 400);
});

test("community comments reject empty and oversized bodies", () => {
  assert.throws(() => parseBody(communityCommentSchema, { body: " " }), (error) => error.status === 400);
  assert.throws(() => parseBody(communityCommentSchema, { body: "x".repeat(2001) }), (error) => error.status === 400);
});

test("Stripe checkout accepts only supported server-priced plans", () => {
  assert.deepEqual(parseBody(billingPlanSchema, { planId: "annual" }), { planId: "annual" });
  assert.throws(() => parseBody(billingPlanSchema, { planId: "free", amount: 0 }), (error) => error.status === 400);
});
