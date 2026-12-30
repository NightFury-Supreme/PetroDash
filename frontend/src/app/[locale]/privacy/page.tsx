import { LegalDocumentView } from '@/components/legal';
import { fetchServerLegalDocument } from '@/utils/serverFetch';

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const initialData = await fetchServerLegalDocument('privacy', locale);
  return <LegalDocumentView type="privacy" initialData={initialData} initialLocale={locale} />;
}
