import { ProfileWorkspace } from "../../../../src/features/auth/components/ProfileWorkspace";
import { PageHeader } from "../../../../src/ui/PageHeader";
export default function PlatformAccountPage() {
  return (
    <>
      <PageHeader
        title="Platform account"
        description="Manage the owner profile and sign-in security."
      />
      <ProfileWorkspace />
    </>
  );
}
