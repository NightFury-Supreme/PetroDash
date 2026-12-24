import { AuthCard, VerifyCoordinator } from '@/components/auth';

export default function VerifyPage() {
  return (
    <main className="bg-background min-h-screen text-foreground">
      <AuthCard>
        <VerifyCoordinator />
      </AuthCard>
    </main>
  );
}
