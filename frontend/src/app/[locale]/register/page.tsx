import { AuthCard, RegisterForm } from '@/components/auth';

export default function RegisterPage() {
  return (
    <main className="bg-background min-h-screen text-foreground">
      <AuthCard>
        <RegisterForm />
      </AuthCard>
    </main>
  );
}
