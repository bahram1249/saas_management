'use client';

import { Save, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { ProjectDetail, WorkspaceRole } from '@abarhost/contracts';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  FormField,
  Input,
  PageHeader,
  Textarea,
} from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText, fieldError } from '@/lib/errors';

export function ProjectSettingsView({
  project,
  role,
  workspaceId,
}: {
  project: ProjectDetail;
  role: WorkspaceRole;
  workspaceId: string;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const canManage = role !== 'VIEWER';

  const [name, setName] = useState(project.name);
  const [slug, setSlug] = useState(project.slug);
  const [description, setDescription] = useState(project.description ?? '');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNameError(null);
    setSaved(false);
    setPending(true);
    try {
      await browserApi.patch(`/workspaces/${workspaceId}/projects/${project.id}`, {
        name: name.trim(),
        slug: slug.trim(),
        description: description.trim(),
      });
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(errorText(locale, err));
      setNameError(fieldError(err, 'name', locale));
    } finally {
      setPending(false);
    }
  }

  async function deleteProject() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await browserApi.delete(`/workspaces/${workspaceId}/projects/${project.id}`);
      router.push('/projects');
      router.refresh();
    } catch (err) {
      setDeleteError(errorText(locale, err));
      setDeleting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={t('projects.settings')}
        description={t('projects.settingsDesc')}
        breadcrumbs={[
          { label: t('common.dashboard'), href: '/dashboard' },
          { label: t('projects.title'), href: '/projects' },
          { label: project.name, href: `/projects/${project.id}` },
          { label: t('common.settings') },
        ]}
      />

      {!canManage ? <Alert variant="warning">{t('common.permissionDeniedDesc')}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>{t('projects.settings')}</CardTitle>
          <CardDescription>{t('projects.settingsDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            {saved ? <Alert variant="success">{t('settings.saved')}</Alert> : null}
            {error ? <Alert variant="danger">{error}</Alert> : null}
            <FormField label={t('projects.name')} htmlFor="name" error={nameError} required>
              <Input
                id="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={!canManage}
              />
            </FormField>
            <FormField label={t('common.slug')} htmlFor="slug" hint={t('projects.slugHint')}>
              <Input
                id="slug"
                value={slug}
                onChange={(event) => setSlug(event.target.value.toLowerCase())}
                dir="ltr"
                className="font-mono text-xs"
                disabled={!canManage}
              />
            </FormField>
            <FormField
              label={t('common.description')}
              htmlFor="description"
              optionalLabel={t('common.optional')}
            >
              <Textarea
                id="description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                disabled={!canManage}
              />
            </FormField>
            {canManage ? (
              <div className="flex justify-end">
                <Button type="submit" loading={pending}>
                  <Save />
                  {t('common.save')}
                </Button>
              </div>
            ) : null}
          </form>
        </CardContent>
      </Card>

      {canManage ? (
        <Card className="border-danger/30">
          <CardHeader>
            <CardTitle className="text-danger-ink">{t('projects.deleteTitle')}</CardTitle>
            <CardDescription>
              {project.serviceCount > 0
                ? t('projects.deleteDisabled')
                : t('projects.deleteWarning')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="danger-outline"
              disabled={project.serviceCount > 0}
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 />
              {t('projects.deleteTitle')}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('projects.deleteTitle')}
        description={t('projects.deleteConfirm').replace('{name}', project.name)}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void deleteProject()}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Alert variant="warning">{t('projects.deleteWarning')}</Alert>
          {deleteError ? <Alert variant="danger">{deleteError}</Alert> : null}
        </div>
      </Dialog>
    </div>
  );
}
