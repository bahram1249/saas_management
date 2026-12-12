import Link from 'next/link';
import { ApiError } from '@abarhost/api-client';
import type { InvitationPreview } from '@abarhost/contracts';
import { Alert, Brand, Card, CardContent } from '@abarhost/ui';
import { getDictionary } from '@abarhost/localization';
import { getMe, serverApi } from '@/lib/api';
import { getLocale } from '@/lib/cookies';
import { InvitationView } from '@/components/invitation-view';

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [locale, me, api] = await Promise.all([getLocale(), getMe(), serverApi()]);
  const dictionary = getDictionary(locale);

  try {
    const preview = await api.get<InvitationPreview>(`/invitations/${token}`, {
      headers: { 'Content-Type': 'application/json' },
    });
    return <InvitationView token={token} preview={preview} me={me} />;
  } catch (error) {
    const invalid = error instanceof ApiError && error.status === 400;
    return (
      <div className="auth-surface flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-10">
        <Brand name={dictionary['common.appName']} tagline={dictionary['common.tagline']} />
        <Card className="w-full max-w-md">
          <CardContent className="space-y-4 p-6">
            <Alert variant="danger" title={dictionary['invitation.invalid']}>
              {invalid
                ? dictionary['errors.INVITATION_INVALID']
                : dictionary['common.somethingWrongDesc']}
            </Alert>
            <Link
              href="/dashboard"
              className="block text-center text-xs font-medium text-accent hover:underline"
            >
              {dictionary['common.goDashboard']}
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }
}
