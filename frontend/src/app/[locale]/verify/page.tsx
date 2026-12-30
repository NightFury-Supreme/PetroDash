import { AuthCard, VerifyCoordinator } from '@/components/auth';

export default function VerifyPage() {
  return (
    <div className="bg-background min-h-screen text-foreground">
      <AuthCard>
        <VerifyCoordinator />
      </AuthCard>
    </div>
  );
}
