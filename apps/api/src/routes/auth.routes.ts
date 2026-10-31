import { Router } from "express";
import {
  acceptInvitationController,
  changePassword,
  confirmEmail,
  confirmResetOtp,
  forgotPassword,
  invitationDetails,
  login,
  logout,
  me,
  onboarding,
  register,
  resendVerification,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";
import { saveWalkthroughOutcome } from "../controllers/walkthrough.controller.js";
import { accountSecurityAction, accountSecurityStatus, accountMfaLogin } from "../controllers/account-security.controller.js";
import {
  loginLimit,
  registerLimit,
  resetLimit,
  otpLimit,
  verificationLimit,
} from "../middleware/rate-limit.js";
import {
  changeEmailRequest,
  profile,
  saveProfile,
} from "../controllers/profile.controller.js";

export const authRouter = Router();
authRouter.post("/login", ...loginLimit, login);
authRouter.post("/login/mfa", ...otpLimit, accountMfaLogin);
authRouter.post("/register", registerLimit, register);
authRouter.post("/forgot-password", ...resetLimit, forgotPassword);
authRouter.post("/forgot-password/verify", ...otpLimit, confirmResetOtp);
authRouter.post("/forgot-password/reset", ...otpLimit, changePassword);
authRouter.post("/verify-email", verificationLimit, confirmEmail);
authRouter.post(
  "/verify-email/resend",
  verificationLimit,
  authenticate,
  resendVerification,
);
authRouter.get("/invitations/:token", invitationDetails);
authRouter.post("/invitations/accept", acceptInvitationController);
authRouter.get("/me", authenticate, me);
authRouter.put("/walkthrough", authenticate, saveWalkthroughOutcome);
authRouter.get("/profile", authenticate, profile);
authRouter.patch("/profile", authenticate, saveProfile);
authRouter.get("/security", authenticate, accountSecurityStatus);
for (const action of ["email/start", "email/confirm", "password/start", "password/confirm", "mfa/start", "mfa/confirm", "mfa/disable/start", "mfa/disable/confirm"]) {
  authRouter.post(`/security/${action}`, ...otpLimit, authenticate, (req, res) => {
    req.params.action = action;
    void accountSecurityAction(req, res);
  });
}
authRouter.post(
  "/profile/email-change",
  verificationLimit,
  authenticate,
  changeEmailRequest,
);
authRouter.post("/onboarding", authenticate, onboarding);
authRouter.post("/logout", logout);
