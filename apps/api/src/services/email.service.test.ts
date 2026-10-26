import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import { MailService, ReloopApiError, type EmailResult } from "reloop-email";
import { environment } from "../config/env.js";
import {
  sendEmail,
  sendEmailChangeConfirmation,
  sendPasswordResetOtp,
  sendRegistrationConfirmation,
  sendTeamInvitation,
  sendTeamWelcome,
} from "./email.service.js";

const originalEnvironment = { ...environment };
const accepted: EmailResult = {
  response: {
    success: true,
    messageId: "test-message",
    id: "test-email",
    status: "queued",
    timestamp: "2026-10-26T00:00:00Z",
  },
  emailError: null,
};
const input = {
  to: "recipient@example.test",
  subject: "Test email",
  text: "Plain text email",
};
const send = spyOn(MailService.prototype, "send");
const errorLog = spyOn(console, "error");
const infoLog = spyOn(console, "info");

beforeEach(() => {
  environment.NODE_ENV = "test";
  environment.RELOOP_API_KEY = "rl_test_placeholder";
  environment.MAIL_FROM = "DigolTech <no-reply@mail.digoltech.com>";
  environment.AUTH_MAIL_FROM = "DigolTech <auth@mail.digoltech.com>";
  send.mockReset();
  send.mockResolvedValue(accepted);
  errorLog.mockImplementation(() => {});
  errorLog.mockClear();
  infoLog.mockImplementation(() => {});
  infoLog.mockClear();
});

afterEach(() => {
  Object.assign(environment, originalEnvironment);
});

afterAll(() => {
  send.mockRestore();
  errorLog.mockRestore();
  infoLog.mockRestore();
});

describe("Reloop email delivery", () => {
  test("transactional plain text uses no-reply and excludes queue keys from the provider payload", async () => {
    expect(
      await sendEmail({ ...input, idempotencyKey: "existing-queue-key" }),
    ).toEqual({ accepted: true });
    expect(send).toHaveBeenCalledWith({
      ...input,
      from: environment.MAIL_FROM,
    });
    expect(send.mock.calls[0][0]).not.toHaveProperty("html");
    expect(send.mock.calls[0][0]).not.toHaveProperty("idempotencyKey");
  });

  test("all account-access helpers use the auth sender and retain HTML", async () => {
    await sendPasswordResetOtp(input.to, "123456");
    await sendRegistrationConfirmation({
      email: input.to,
      firstName: "Test",
      verificationUrl: "https://example.test/verify",
    });
    await sendEmailChangeConfirmation({
      email: input.to,
      firstName: "Test",
      verificationUrl: "https://example.test/change",
    });
    await sendTeamInvitation({
      email: input.to,
      firstName: "Test",
      inviterName: "Owner",
      agencyName: "Agency",
      invitationUrl: "https://example.test/invite",
    });
    await sendTeamWelcome({
      email: input.to,
      firstName: "Test",
      inviterName: "Owner",
      agencyName: "Agency",
      loginUrl: "https://example.test/login",
    });
    expect(send).toHaveBeenCalledTimes(5);
    for (const [payload] of send.mock.calls) {
      expect(payload.from).toBe(environment.AUTH_MAIL_FROM);
      expect(payload.html).toContain("<html");
    }
  });

  test("API errors become generic delivery errors without leaking details", async () => {
    send.mockResolvedValue({
      response: null,
      emailError: new ReloopApiError(401, "Unauthorized", {
        message: "provider-private-diagnostic",
      }),
    });
    await expect(sendEmail(input)).rejects.toThrow("Email delivery failed");
    expect(errorLog).toHaveBeenCalledWith("Reloop email delivery failed", {
      status: 401,
    });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(
      "provider-private",
    );
  });

  test("thrown exceptions become generic delivery errors", async () => {
    send.mockRejectedValue(new Error("private network failure"));
    await expect(sendEmail(input)).rejects.toThrow("Email delivery failed");
    expect(errorLog).toHaveBeenCalledWith("Reloop email delivery failed", {});
  });

  test("unsuccessful responses are rejected", async () => {
    send.mockResolvedValue({
      ...accepted,
      response: { ...accepted.response!, success: false },
    });
    await expect(sendEmail(input)).rejects.toThrow("Email delivery failed");
  });

  test("a local 15-second deadline rejects a hanging send without retrying", async () => {
    const nativeSetTimeout = globalThis.setTimeout;
    const timer = spyOn(globalThis, "setTimeout");
    timer.mockImplementation(((callback: () => void, delay?: number) =>
      nativeSetTimeout(
        callback,
        delay === 15000 ? 0 : delay,
      )) as typeof setTimeout);
    send.mockImplementation(() => new Promise<EmailResult>(() => {}));
    try {
      await expect(sendEmail(input)).rejects.toThrow("Email delivery failed");
      expect(timer.mock.calls.some(([, delay]) => delay === 15000)).toBe(true);
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      timer.mockRestore();
    }
  });

  test("missing keys simulate non-sensitive development mail", async () => {
    environment.RELOOP_API_KEY = undefined;
    expect(await sendEmail(input)).toEqual({ accepted: false });
    expect(send).not.toHaveBeenCalled();
    expect(infoLog).toHaveBeenCalledTimes(1);
  });

  test("missing keys reject sensitive and production mail without logging content", async () => {
    environment.RELOOP_API_KEY = undefined;
    await expect(
      sendEmail({ ...input, sensitive: true }),
    ).rejects.toMatchObject({
      statusCode: 503,
    });
    environment.NODE_ENV = "production";
    await expect(sendEmail(input)).rejects.toMatchObject({ statusCode: 503 });
    expect(send).not.toHaveBeenCalled();
    expect(infoLog).not.toHaveBeenCalled();
  });
});
