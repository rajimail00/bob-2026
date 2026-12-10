import request from "supertest";
import { describe, expect, it, vi } from "vitest";

const sentCodes: Record<string, string> = {};
const sentResetCodes: Record<string, string> = {};
vi.mock("../../../lib/mailer.js", () => ({
  sendVerificationEmail: vi.fn(async (to: string, code: string) => {
    sentCodes[to] = code;
  }),
  sendPasswordResetEmail: vi.fn(async (to: string, code: string) => {
    sentResetCodes[to] = code;
  }),
}));

const { createApp } = await import("../../../app.js");
const { UserModel } = await import("../auth.model.js");

const app = createApp();

async function registerAndGetCode(email: string) {
  await request(app).post("/api/v1/auth/register").send({ email, password: "correct-horse-1" });
  return sentCodes[email];
}

describe("auth flow", () => {
  it("requires authentication to delete an account", async () => {
    const response = await request(app).delete("/api/v1/auth/account");

    expect(response.status).toBe(401);
  });
  it("rejects login before the email is verified", async () => {
    const email = "worker@example.com";
    const registerRes = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password: "correct-horse-1", locale: "de" });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.email).toBe(email);

    const earlyLogin = await request(app).post("/api/v1/auth/login").send({ email, password: "correct-horse-1" });
    expect(earlyLogin.status).toBe(403);
    expect(earlyLogin.body.error.errorId).toBe("EMAIL_NOT_VERIFIED");
  });

  it("resends a fresh verification code when re-registering an unverified account", async () => {
    const email = "interrupted-signup@example.com";
    const firstCode = await registerAndGetCode(email);
    expect(firstCode).toMatch(/^\d{6}$/);

    const retry = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password: "updated-horse-2", locale: "fr" });
    expect(retry.status).toBe(201);
    expect(retry.body.email).toBe(email);

    const secondCode = sentCodes[email];
    expect(secondCode).toMatch(/^\d{6}$/);

    // Verify with the latest issued code and confirm login works with the updated password.
    const verifyRes = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ email, code: secondCode });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.user.isEmailVerified).toBe(true);
    expect(verifyRes.body.user.locale).toBe("fr");

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "updated-horse-2" });
    expect(loginRes.status).toBe(200);
  });

  it("completes register -> verify -> login -> me -> refresh -> logout", async () => {
    const email = "full-flow@example.com";
    const code = await registerAndGetCode(email);
    expect(code).toMatch(/^\d{6}$/);

    const verifyRes = await request(app).post("/api/v1/auth/verify-email").send({ email, code });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.accessToken).toBeTruthy();
    expect(verifyRes.body.user.isEmailVerified).toBe(true);

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "correct-horse-1" });
    expect(loginRes.status).toBe(200);
    const { accessToken, refreshToken } = loginRes.body;

    const meRes = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe(email);

    const refreshRes = await request(app).post("/api/v1/auth/refresh").send({ refreshToken });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeTruthy();

    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(logoutRes.status).toBe(204);

    // The old refresh token was invalidated by logout (tokenVersion bump).
    const staleRefresh = await request(app).post("/api/v1/auth/refresh").send({ refreshToken });
    expect(staleRefresh.status).toBe(401);
  });

  it("saves, returns, and removes a user's saved address", async () => {
    const email = "saved-address@example.com";
    const code = await registerAndGetCode(email);
    const verified = await request(app).post("/api/v1/auth/verify-email").send({ email, code });
    const token = verified.body.accessToken;

    const saved = await request(app)
      .put("/api/v1/auth/saved-addresses/home")
      .set("Authorization", `Bearer ${token}`)
      .send({
        address: "42 Market Road, Thiruvananthapuram",
        addressDetails: "Near the library",
        location: { lat: 8.5241, lng: 76.9366 },
      });

    expect(saved.status).toBe(200);
    expect(saved.body.user.savedAddresses).toEqual([
      expect.objectContaining({ slot: "home", address: "42 Market Road, Thiruvananthapuram" }),
    ]);

    const customSaved = await request(app)
      .post("/api/v1/auth/saved-addresses")
      .set("Authorization", `Bearer ${token}`)
      .send({
        label: "Hostel",
        address: "8 Campus Road, Thiruvananthapuram",
        addressDetails: "Block C",
        location: { lat: 8.525, lng: 76.937 },
      });

    expect(customSaved.status).toBe(201);
    const customAddress = customSaved.body.user.savedAddresses.find((address: { slot: string }) =>
      address.slot.startsWith("custom_")
    );
    expect(customAddress).toEqual(expect.objectContaining({ label: "Hostel" }));

    const removed = await request(app)
      .delete("/api/v1/auth/saved-addresses/home")
      .set("Authorization", `Bearer ${token}`);
    expect(removed.status).toBe(200);
    expect(removed.body.user.savedAddresses).toEqual([
      expect.objectContaining({ slot: customAddress.slot, label: "Hostel" }),
    ]);
  });

  it("allows a profile photo to be removed", async () => {
    const email = "remove-photo@example.com";
    const code = await registerAndGetCode(email);
    const verified = await request(app).post("/api/v1/auth/verify-email").send({ email, code });
    const token = verified.body.accessToken;

    const withPhoto = await request(app)
      .post("/api/v1/auth/profile")
      .set("Authorization", `Bearer ${token}`)
      .send({ firstName: "Photo", lastName: "Owner", photoUrl: "https://example.com/profile.jpg" });
    expect(withPhoto.status).toBe(200);
    expect(withPhoto.body.user.photoUrl).toBe("https://example.com/profile.jpg");

    const withoutPhoto = await request(app)
      .post("/api/v1/auth/profile")
      .set("Authorization", `Bearer ${token}`)
      .send({ firstName: "Photo", lastName: "Owner", photoUrl: null });
    expect(withoutPhoto.status).toBe(200);
    expect(withoutPhoto.body.user.photoUrl).toBeUndefined();
  });

  it("rejects an incorrect verification code", async () => {
    const email = "bad-code@example.com";
    await registerAndGetCode(email);
    const res = await request(app).post("/api/v1/auth/verify-email").send({ email, code: "000000" });
    expect(res.status).toBe(400);
  });

  it("rejects duplicate registration", async () => {
    const email = "dup@example.com";
    const code = await registerAndGetCode(email);
    await request(app).post("/api/v1/auth/verify-email").send({ email, code });
    const second = await request(app).post("/api/v1/auth/register").send({ email, password: "another-pass-1" });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("CONFLICT");
  });

  it("rejects invalid email format at the validation boundary", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({ email: "not-an-email", password: "x" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects login with wrong password", async () => {
    await registerAndGetCode("wrongpass@example.com");
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "wrongpass@example.com", password: "totally-wrong" });
    expect(res.status).toBe(401);
  });

  it("resets a verified account password without revealing unknown emails", async () => {
    const email = "password-reset@example.com";
    const verifyCode = await registerAndGetCode(email);
    await request(app).post("/api/v1/auth/verify-email").send({ email, code: verifyCode });
    const sessionBeforeReset = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "correct-horse-1" });

    const unknown = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "unknown@example.com" });
    expect(unknown.status).toBe(204);

    const requested = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email });
    expect(requested.status).toBe(204);
    expect(sentResetCodes[email]).toMatch(/^\d{6}$/);

    const invalid = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ email, code: "000000", password: "new-correct-horse-2" });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.errorId).toBe("PASSWORD_RESET_INVALID");

    const reset = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ email, code: sentResetCodes[email], password: "new-correct-horse-2" });
    expect(reset.status).toBe(204);

    const oldLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "correct-horse-1" });
    expect(oldLogin.status).toBe(401);

    const staleRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: sessionBeforeReset.body.refreshToken });
    expect(staleRefresh.status).toBe(401);

    const newLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "new-correct-horse-2" });
    expect(newLogin.status).toBe(200);

    const reused = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ email, code: sentResetCodes[email], password: "another-password" });
    expect(reused.status).toBe(400);
  });

  it("returns 401 for /auth/me without a token", async () => {
    const res = await request(app).get("/api/v1/auth/me");
    expect(res.status).toBe(401);
  });

  it("persists authenticated notification preference updates with safe defaults", async () => {
    const email = "notification-preferences@example.com";
    const code = await registerAndGetCode(email);
    const verified = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ email, code });
    const accessToken = verified.body.accessToken as string;

    expect(verified.body.user.notificationPrefs).toMatchObject({
      newApplicant: true,
      newMessage: true,
      offers: true,
      applicationUpdates: true,
      jobStatusChanges: true,
      jobEdits: true,
      cancellations: true,
      completions: true,
      jobWon: true,
    });

    const unauthenticated = await request(app)
      .patch("/api/v1/auth/notification-preferences")
      .send({ newMessage: false });
    expect(unauthenticated.status).toBe(401);

    const updated = await request(app)
      .patch("/api/v1/auth/notification-preferences")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ newMessage: false, cancellations: false });
    expect(updated.status).toBe(200);
    expect(updated.body.user.notificationPrefs.newMessage).toBe(false);
    expect(updated.body.user.notificationPrefs.cancellations).toBe(false);
    expect(updated.body.user.notificationPrefs.offers).toBe(true);

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "correct-horse-1" });
    expect(login.body.user.notificationPrefs.newMessage).toBe(false);
    expect(login.body.user.notificationPrefs.cancellations).toBe(false);
  });

  it("persists an authenticated locale preference across me and login", async () => {
    const email = "locale-preference@example.com";
    const code = await registerAndGetCode(email);
    const verified = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ email, code });
    const accessToken = verified.body.accessToken as string;

    const unauthenticated = await request(app)
      .patch("/api/v1/auth/locale")
      .send({ locale: "fr" });
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.errorId).toBe("AUTH_REQUIRED");

    const invalid = await request(app)
      .patch("/api/v1/auth/locale")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ locale: "it" });
    expect(invalid.status).toBe(400);

    const updated = await request(app)
      .patch("/api/v1/auth/locale")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ locale: "fr" });
    expect(updated.status).toBe(200);
    expect(updated.body.user.locale).toBe("fr");

    const me = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.locale).toBe("fr");

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "correct-horse-1" });
    expect(login.status).toBe(200);
    expect(login.body.user.locale).toBe("fr");
  });

  it("returns stable error identifiers without removing legacy fields", async () => {
    const email = "stable-error@example.com";
    const code = await registerAndGetCode(email);
    await request(app).post("/api/v1/auth/verify-email").send({ email, code });

    const duplicate = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password: "another-pass-1" });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toMatchObject({
      code: "CONFLICT",
      errorId: "EMAIL_EXISTS",
      message: "An account with this email already exists.",
    });
  });

  it("anonymizes an account and releases its original email", async () => {
    const email = "delete-account@example.com";
    const password = "correct-horse-1";

    const code = await registerAndGetCode(email);

    const verifyResponse = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ email, code });

    expect(verifyResponse.status).toBe(200);

    const {
      accessToken,
      refreshToken,
      user,
    } = verifyResponse.body;

    await UserModel.findByIdAndUpdate(user.id, {
      firstName: "Personal",
      lastName: "Name",
      phone: "123456789",
      bio: "Private biography",
      photoUrl: "https://example.com/private-photo.jpg",
      rating: {
        average: 4.5,
        count: 10,
      },
      workerProfile: {
        categories: ["cleaning"],
        serviceHours: "standard",
        completedJobsCount: 5,
      },
    });

    const deleteResponse = await request(app)
      .delete("/api/v1/auth/account")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(deleteResponse.status).toBe(204);

    const deletedAccount = await UserModel.findById(user.id).select(
      "+passwordHash +emailVerificationCodeHash +emailVerificationExpiresAt"
    );

    expect(deletedAccount).toBeTruthy();
    expect(deletedAccount?.status).toBe("deleted");
    expect(deletedAccount?.deletedAt).toBeTruthy();

    expect(deletedAccount?.email).toBe(
      `deleted+${user.id}@deleted.invalid`
    );

    expect(deletedAccount?.firstName).toBe("Deleted");
    expect(deletedAccount?.lastName).toBe("user");
    expect(deletedAccount?.photoUrl).toBeUndefined();
    expect(deletedAccount?.phone).toBeUndefined();
    expect(deletedAccount?.bio).toBeUndefined();
    expect(deletedAccount?.workerProfile).toBeUndefined();
    expect(deletedAccount?.rating?.average).toBe(0);
    expect(deletedAccount?.rating?.count).toBe(0);
    expect(deletedAccount?.isEmailVerified).toBe(false);

    // The old access token must stop working.
    const meResponse = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(meResponse.status).toBe(401);

    // The old refresh token must stop working.
    const refreshResponse = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken });

    expect(refreshResponse.status).toBe(401);

    // The old login credentials must stop working.
    const loginResponse = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password });

    expect(loginResponse.status).toBe(401);

    // The original email can now be registered again.
    const registerAgainResponse = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email,
        password: "new-correct-horse-1",
        locale: "en",
      });

    expect(registerAgainResponse.status).toBe(201);
  });

  it("prevents a banned account from deleting itself or reusing its email", async () => {
    const email = "banned-account@example.com";
    const password = "correct-horse-1";

    const code = await registerAndGetCode(email);

    const verifyResponse = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ email, code });

    expect(verifyResponse.status).toBe(200);

    const { accessToken, user } = verifyResponse.body;

    await UserModel.findByIdAndUpdate(user.id, {
      status: "banned",
    });

    const deleteResponse = await request(app)
      .delete("/api/v1/auth/account")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(deleteResponse.status).toBe(401);

    const registerAgainResponse = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email,
        password: "another-correct-password",
        locale: "en",
      });

    expect(registerAgainResponse.status).toBe(409);

    const bannedAccount = await UserModel.findById(user.id);

    expect(bannedAccount?.status).toBe("banned");
    expect(bannedAccount?.email).toBe(email);
  });
});
