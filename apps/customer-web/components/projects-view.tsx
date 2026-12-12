'use client';

import { ArrowUpRight, FolderKanban, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { ProjectSummary, WorkspaceRole } from '@abarhost/contracts';
import {
  Alert,
  Badge,
  Button,
  Dialog,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Textarea,
  statusTone,
} from '@abarhost/ui';
import { formatRelativeTime } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText, fieldError } from '@/lib/errors';

function kindLabel(dictionary: Record<string, string>, kind: string): string {
  return dictionary[`projects.kind.${kind.toLowerCase()}`] ?? kind;
}

export function ProjectsView({
  projects,
  role,
  workspaceId,
  initialOpen,
}: {
  projects: ProjectSummary[];
  role: WorkspaceRole;
  workspaceId: string;
  initialOpen: boolean;
}) {
  const { t, locale, dictionary } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(initialOpen);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const canCreate = role !== 'VIEWER';
  const dict = dictionary as unknown as Record<string, string>;

  function resetForm() {
    setName('');
    setSlug('');
    setDescription('');
    setError(null);
    setNameError(null);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNameError(null);
    setPending(true);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/projects`, {
        name: name.trim(),
        ...(slug.trim() ? { slug: slug.trim().toLowerCase() } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
      });
      resetForm();
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(errorText(locale, err));
      setNameError(fieldError(err, 'name', locale));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('projects.title')}
        description={t('projects.subtitle')}
        actions={
          canCreate ? (
            <Button onClick={() => setOpen(true)}>
              <Plus />
              {t('projects.new')}
            </Button>
          ) : undefined
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={t('projects.empty')}
          description={t('projects.emptyDesc')}
          action={
            canCreate ? (
              <Button size="sm" onClick={() => setOpen(true)}>
                <Plus />
                {t('projects.emptyCta')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <Link
              key={project.id}
              href={`/projects/${project.id}`}
              className="group flex flex-col rounded-xl border border-line bg-surface p-5 shadow-xs transition-colors hover:border-accent/35 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
            >
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-ink-muted transition-colors group-hover:bg-accent-soft group-hover:text-accent-ink">
                  <FolderKanban className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{project.name}</p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-ink-faint" dir="ltr">
                    {project.slug}
                  </p>
                </div>
                <ArrowUpRight className="size-4 text-ink-faint transition-colors group-hover:text-accent rtl:-scale-x-100" />
              </div>

              {project.description ? (
                <p className="mt-3 line-clamp-2 text-xs leading-6 text-ink-muted">
                  {project.description}
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap gap-1.5">
                {project.environments.map((environment) => (
                  <Badge key={environment.id} tone={statusTone[environment.kind] ?? 'neutral'}>
                    {kindLabel(dict, environment.kind)}
                  </Badge>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[11px] text-ink-muted">
                <span>
                  {t('projects.serviceCount').replace('{count}', String(project.serviceCount))}
                </span>
                <span suppressHydrationWarning>
                  {formatRelativeTime(project.updatedAt, locale)}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          resetForm();
        }}
        title={t('projects.createTitle')}
        description={t('projects.createDesc')}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setOpen(false);
                resetForm();
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="create-project-form" loading={pending}>
              {t('projects.createSubmit')}
            </Button>
          </>
        }
      >
        <form id="create-project-form" onSubmit={create} className="space-y-4" noValidate>
          {error ? <Alert variant="danger">{error}</Alert> : null}
          <FormField label={t('projects.name')} htmlFor="project-name" error={nameError} required>
            <Input
              id="project-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('projects.namePlaceholder')}
              autoFocus
              required
            />
          </FormField>
          <FormField label={t('common.slug')} htmlFor="project-slug" hint={t('projects.slugHint')}>
            <Input
              id="project-slug"
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              dir="ltr"
              className="font-mono text-xs"
              placeholder="online-shop"
            />
          </FormField>
          <FormField
            label={t('common.description')}
            htmlFor="project-description"
            optionalLabel={t('common.optional')}
          >
            <Textarea
              id="project-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('projects.descriptionHint')}
            />
          </FormField>
        </form>
      </Dialog>
    </div>
  );
}
