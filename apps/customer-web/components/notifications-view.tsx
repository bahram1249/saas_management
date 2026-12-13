'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState } from '@abarhost/ui';
import { formatRelativeTime, isLocale } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';

type Notification = {
  id: string;
  type: string;
  titleKey: string;
  bodyKey: string;
  metadata: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
};

export function NotificationsView({
  workspaceId,
  initial,
}: {
  workspaceId: string;
  initial: { items: Notification[]; unread: number };
}) {
  const { t, locale, dictionary } = useI18n();
  const language = isLocale(locale) ? locale : 'fa';
  const dict = dictionary as unknown as Record<string, string>;
  const router = useRouter();
  const [items, setItems] = useState(initial.items);
  const [busy, setBusy] = useState<string | null>(null);
  const unread = items.filter((item) => !item.readAt).length;

  async function markRead(id: string) {
    setBusy(id);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/notifications/${id}/read`, {});
      setItems((current) =>
        current.map((item) =>
          item.id === id ? { ...item, readAt: new Date().toISOString() } : item,
        ),
      );
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function markAll() {
    setBusy('all');
    try {
      await browserApi.post(`/workspaces/${workspaceId}/notifications/read-all`, {});
      setItems((current) =>
        current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })),
      );
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          {unread > 0 ? t('notifications.unread', { count: unread }) : t('notifications.allRead')}
        </p>
        <Button
          size="sm"
          variant="secondary"
          disabled={unread === 0}
          loading={busy === 'all'}
          onClick={() => void markAll()}
        >
          <CheckCheck />
          {t('notifications.markAll')}
        </Button>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="pt-4">
            <EmptyState
              icon={Bell}
              title={t('notifications.empty')}
              description={t('notifications.emptyDesc')}
              className="border-0 bg-transparent px-0 py-6"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className={item.readAt ? 'opacity-75' : undefined}>
              <CardHeader className="flex-row items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                    {dict[item.titleKey] ?? item.type}
                    {!item.readAt ? <Badge tone="accent">{t('notifications.new')}</Badge> : null}
                  </CardTitle>
                  <p className="mt-1 text-xs leading-6 text-ink-muted">
                    {dict[item.bodyKey] ?? t('notifications.genericBody')}
                  </p>
                  {typeof item.metadata?.name === 'string' ? (
                    <p className="mt-1 font-mono text-[11px] text-ink-soft" dir="ltr">
                      {item.metadata.name}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span className="text-[11px] text-ink-faint">
                    {formatRelativeTime(item.createdAt, language)}
                  </span>
                  {!item.readAt ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={busy === item.id}
                      onClick={() => void markRead(item.id)}
                    >
                      {t('notifications.markRead')}
                    </Button>
                  ) : null}
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
