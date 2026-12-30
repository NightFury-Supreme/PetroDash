import { LegalDocumentView } from '@/components/legal';
import { fetchServerLegalDocument } from '@/utils/serverFetch';

export default async function TermsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const initialData = await fetchServerLegalDocument('terms', locale);
  return <LegalDocumentView type="terms" initialData={initialData} initialLocale={locale} />;
}
