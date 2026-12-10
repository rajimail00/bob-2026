import request from "supertest";
import { describe, expect, it, vi } from "vitest";

const mockSendPushNotification = vi.fn();
vi.mock("../../../lib/mailer.js", () => ({ sendVerificationEmail: vi.fn() }));
vi.mock("../../../lib/push.js", () => ({
  sendPushNotification: mockSendPushNotification,
}));

const { createApp } = await import("../../../app.js");
const { UserModel } = await import("../../auth/auth.model.js");
const { createNotification } = await import("../notification.service.js");

const app = createApp();

async function createVerifiedUser(email: string, locale: "en" | "de" | "es" | "fr" = "en") {
  const register = await request(app).post("/api/v1/auth/register").send({
    email,
    password: "correct-horse-1",
    locale,
  });
  const user = await UserModel.findById(register.body.userId);
  user!.isEmailVerified = true;
  await user!.save();
  const login = await request(app).post("/api/v1/auth/login").send({
    email,
    password: "correct-horse-1",
  });
  return {
    userId: register.body.userId as string,
    accessToken: login.body.accessToken as string,
  };
}

describe("push notifications", () => {
  it("registers, reassigns across accounts, unregisters, and clears push tokens cleanly", async () => {
    const userA = await createVerifiedUser("push-a@example.com");
    const userB = await createVerifiedUser("push-b@example.com");
    const deviceToken = "fcm_device_token_1234567890";

    const regA = await request(app)
      .post("/api/v1/auth/push-token")
      .set("Authorization", `Bearer ${userA.accessToken}`)
      .send({ token: deviceToken });
    expect(regA.status).toBe(204);

    // Re-registering the same physical device token on User B removes it from User A.
    const regB = await request(app)
      .post("/api/v1/auth/push-token")
      .set("Authorization", `Bearer ${userB.accessToken}`)
      .send({ token: deviceToken });
    expect(regB.status).toBe(204);

    const docA = await UserModel.findById(userA.userId).select("+pushTokens");
    const docB = await UserModel.findById(userB.userId).select("+pushTokens");
    expect(docA?.pushTokens).toEqual([]);
    expect(docB?.pushTokens).toEqual([deviceToken]);

    // Tokens must never leak in public /auth/me responses.
    const meB = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${userB.accessToken}`);
    expect(meB.status).toBe(200);
    expect(meB.body.user.pushTokens).toBeUndefined();

    // Unregister removes the token on logout.
    const delB = await request(app)
      .delete("/api/v1/auth/push-token")
      .set("Authorization", `Bearer ${userB.accessToken}`)
      .send({ token: deviceToken });
    expect(delB.status).toBe(204);

    const afterDeleteB = await UserModel.findById(userB.userId).select("+pushTokens");
    expect(afterDeleteB?.pushTokens).toEqual([]);
  });

  it("sends localized push notifications respecting user prefs and prunes dead tokens", async () => {
    mockSendPushNotification.mockReset();
    const user = await createVerifiedUser("push-de@example.com", "de");
    const validToken = "valid_fcm_token_1234567890";
    const deadToken = "dead_fcm_token_0987654321";

    await request(app)
      .post("/api/v1/auth/push-token")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ token: validToken });
    await request(app)
      .post("/api/v1/auth/push-token")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ token: deadToken });

    mockSendPushNotification.mockResolvedValueOnce({
      sent: 1,
      invalidTokens: [deadToken],
    });

    await createNotification({
      recipientId: user.userId,
      type: "new_message",
      data: { jobId: "job-1", workerId: "worker-1", messageId: "msg-1" },
    });

    expect(mockSendPushNotification).toHaveBeenCalledWith({
      tokens: [validToken, deadToken],
      title: "BOB",
      body: "Du hast eine neue Nachricht erhalten",
      data: expect.objectContaining({
        type: "new_message",
        jobId: "job-1",
        workerId: "worker-1",
        messageId: "msg-1",
      }),
    });

    // Stale token was pruned automatically.
    const updatedUser = await UserModel.findById(user.userId).select("+pushTokens");
    expect(updatedUser?.pushTokens).toEqual([validToken]);

    // Turning off newMessage preference suppresses push delivery too.
    mockSendPushNotification.mockReset();
    await request(app)
      .patch("/api/v1/auth/notification-preferences")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ newMessage: false });

    await createNotification({
      recipientId: user.userId,
      type: "new_message",
      data: { jobId: "job-1", workerId: "worker-1" },
    });

    expect(mockSendPushNotification).not.toHaveBeenCalled();
  });
});
