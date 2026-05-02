import type { FastifyPluginAsync } from "fastify";

import { authController } from "./controller.js";

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", authController.getStatus.bind(authController));
  app.post(
    "/verification-codes",
    authController.sendVerificationCode.bind(authController)
  );
  app.post("/login/code", authController.loginByCode.bind(authController));
  app.post(
    "/login/password",
    authController.loginByPassword.bind(authController)
  );
  app.post("/register", authController.register.bind(authController));
  app.post(
    "/forgot-password/verification-codes",
    authController.sendPasswordResetCode.bind(authController)
  );
  app.post("/reset-password", authController.resetPassword.bind(authController));
  app.post("/change-password", authController.changePassword.bind(authController));
  app.post("/logout", authController.logout.bind(authController));
  app.get("/session", authController.getCurrentSession.bind(authController));
};
