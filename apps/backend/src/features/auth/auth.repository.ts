import { UserModel, type UserDocument } from "./auth.model.js";

export const authRepository = {
  findByEmail(email: string, withSecrets = false) {
    const query = UserModel.findOne({ email });
    return withSecrets
      ? query.select(
        "+passwordHash +emailVerificationCodeHash +emailVerificationExpiresAt +passwordResetCodeHash +passwordResetExpiresAt +refreshTokenVersion"
      )
      : query;
  },

  findById(id: string) {
    return UserModel.findById(id);
  },

  findByIdWithPushTokens(id: string) {
    return UserModel.findById(id).select("+pushTokens");
  },

  async registerPushToken(userId: string, token: string) {
    // Reassign device tokens atomically if a shared device switches accounts without logging out.
    await UserModel.updateMany({ _id: { $ne: userId }, pushTokens: token }, { $pull: { pushTokens: token } });
    await UserModel.findByIdAndUpdate(userId, { $pull: { pushTokens: token } });
    await UserModel.findByIdAndUpdate(userId, { $push: { pushTokens: { $each: [token], $slice: -10 } } });
  },

  async unregisterPushToken(userId: string, token: string) {
    await UserModel.findByIdAndUpdate(userId, { $pull: { pushTokens: token } });
  },

  async removePushTokens(userId: string, tokens: string[]) {
    if (tokens.length === 0) return;
    await UserModel.findByIdAndUpdate(userId, { $pull: { pushTokens: { $in: tokens } } });
  },

  create(data: Pick<UserDocument, "email" | "passwordHash" | "locale">) {
    return UserModel.create(data);
  },

  async save(user: UserDocument) {
    await user.save();
    return user;
  },
};
