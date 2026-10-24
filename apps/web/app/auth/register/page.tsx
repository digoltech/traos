import { Translate } from "../../../src/i18n/Translate";
import { cn } from "../../../src/lib/utils";
import Link from "next/link";
import { RegistrationFlow } from "../../../src/features/auth/components/RegistrationFlow";
import { AuthLayout } from "../../../src/features/auth/components/AuthLayout";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; interval?: string }>;
}) {
  const selection = await searchParams;
  return (
    <AuthLayout>
      <div className={cn("auth-card-stack auth-card-stack-wide")}>
        <div className={cn("auth-heading")}>
          <p className={cn("eyebrow")}>
            <Translate text={"START YOUR JOURNEY"} />
          </p>
          <h2>
            <Translate text={"Create your account"} />
          </h2>
          <p>
            <Translate
              text={
                "Create your account, confirm your email, and set up your business. Review your subscription before checkout."
              }
            />
          </p>
        </div>
        <RegistrationFlow
          planSlug={
            selection.plan && /^[a-z0-9-]{1,80}$/.test(selection.plan)
              ? selection.plan
              : undefined
          }
          interval={selection.interval === "yearly" ? "yearly" : "monthly"}
        />
        <p className={cn("auth-bottom-link")}>
          <Translate text={"Already have an account?"} />{" "}
          <Link href="/auth/login">
            <Translate text={"Sign in"} />
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
