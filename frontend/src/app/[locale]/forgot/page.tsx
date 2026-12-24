import { AuthCard, ForgotCoordinator } from '@/components/auth';

export default function ForgotPage() {
  return (
    <main className="bg-background min-h-screen text-foreground">
      <AuthCard>
        <ForgotCoordinator />
      </AuthCard>
    </main>
  );
}
