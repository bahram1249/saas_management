'use client';

import '@xterm/xterm/css/xterm.css';
import { Activity, Download, Play, Search, TerminalSquare, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  Input,
  toast,
} from '@abarhost/ui';
import { formatBytes, formatRelativeTime } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';

interface LogItem {
  id: string;
  stream: 'STDOUT' | 'STDERR';
  line: string;
  loggedAt: string;
}

interface MetricItem {
  cpuPercent: number;
  memoryBytes: string;
  memoryLimitBytes: string;
  networkRxBytes: string;
  networkTxBytes: string;
  pids: number;
  sampledAt: string;
}

interface TerminalSession {
  id: string;
  token: string;
  expiresAt: string;
  ttlSeconds: number;
}

function Sparkline({ values, max }: { values: number[]; max: number }) {
  if (values.length === 0) return null;
  const width = 220;
  const height = 48;
  const ceiling = Math.max(max, 1);
  const points = values
    .map((value, index) => {
      const x = values.length === 1 ? width : (index / (values.length - 1)) * width;
      const y = height - Math.min(1, Math.max(0, value / ceiling)) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-12 w-full" aria-hidden>
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="text-accent"
      />
    </svg>
  );
}

export function ServiceObservability({
  serviceId,
  projectId,
  workspaceId,
  canManage,
}: {
  serviceId: string;
  projectId: string;
  workspaceId: string;
  canManage: boolean;
}) {
  const { t, locale } = useI18n();
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [logQuery, setLogQuery] = useState('');
  const [logsBusy, setLogsBusy] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<MetricItem[]>([]);
  const [metricsBusy, setMetricsBusy] = useState(false);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [terminalError, setTerminalError] = useState<string | null>(null);
  const terminalHost = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<{
    socket: WebSocket;
    term: { dispose: () => void; write: (value: string) => void };
    fit: { fit: () => void; dispose: () => void };
    session: TerminalSession;
  } | null>(null);

  const base = `/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}`;

  const loadLogs = useCallback(
    async (query = '') => {
      try {
        const response = await browserApi.get<{ items: LogItem[] }>(
          `${base}/logs${query ? `?query=${encodeURIComponent(query)}` : ''}`,
        );
        setLogs(response.items);
      } catch (error) {
        setLogsError(errorText(locale, error));
      }
    },
    [base, locale],
  );

  const loadMetrics = useCallback(async () => {
    try {
      const response = await browserApi.get<{ items: MetricItem[] }>(`${base}/metrics?minutes=60`);
      setMetrics(response.items);
    } catch (error) {
      setMetricsError(errorText(locale, error));
    }
  }, [base, locale]);

  useEffect(() => {
    void loadLogs();
    void loadMetrics();
  }, [loadLogs, loadMetrics]);

  async function fetchLogs() {
    setLogsBusy(true);
    setLogsError(null);
    try {
      const response = await browserApi.post<{ items: LogItem[] }>(`${base}/logs/fetch`, {
        tail: 300,
      });
      setLogs(response.items);
      toast.success(t('serviceDetail.logsFetched'));
    } catch (error) {
      setLogsError(errorText(locale, error));
    } finally {
      setLogsBusy(false);
    }
  }

  async function fetchMetrics() {
    setMetricsBusy(true);
    setMetricsError(null);
    try {
      const response = await browserApi.post<{ items: MetricItem[] }>(`${base}/metrics/fetch`, {});
      setMetrics(response.items);
      toast.success(t('serviceDetail.metricsFetched'));
    } catch (error) {
      setMetricsError(errorText(locale, error));
    } finally {
      setMetricsBusy(false);
    }
  }

  function downloadLogs() {
    const url = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'}/api${base}/logs/download`;
    window.open(url, '_blank');
  }

  const closeTerminal = useCallback(async () => {
    const current = terminalRef.current;
    terminalRef.current = null;
    if (current) {
      try {
        if (current.socket.readyState === WebSocket.OPEN) {
          current.socket.send(JSON.stringify({ type: 'close' }));
        }
        current.socket.close();
      } catch {
        // Ignore socket close failures.
      }
      current.fit.dispose();
      current.term.dispose();
      await browserApi
        .delete(`${base}/terminal/sessions/${current.session.id}`)
        .catch(() => undefined);
    }
    setTerminalOpen(false);
  }, [base]);

  async function openTerminal() {
    setTerminalError(null);
    setTerminalOpen(true);
    try {
      const session = await browserApi.post<TerminalSession>(`${base}/terminal/sessions`, {});
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
      ]);
      if (!terminalHost.current) throw new Error('terminal host is not ready');
      const term = new Terminal({
        cursorBlink: true,
        fontFamily: 'monospace',
        fontSize: 12,
        theme: { background: '#0b1020', foreground: '#e6e8ef' },
        rows: 20,
        cols: 80,
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(terminalHost.current);
      fit.fit();
      term.focus();
      term.writeln(`AbarHost terminal · ${session.expiresAt}`);
      term.write('$ ');
      const wsBase =
        process.env.NEXT_PUBLIC_API_WS_URL ??
        `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.hostname}:4000`;
      const socket = new WebSocket(
        `${wsBase}/ws/terminal?session=${encodeURIComponent(session.id)}&token=${encodeURIComponent(session.token)}`,
      );
      let buffer = '';
      socket.onmessage = (event) => {
        const message = JSON.parse(String(event.data)) as {
          type: string;
          data?: string;
          message?: string;
          exitCode?: number;
        };
        if (message.type === 'output') {
          if (message.data) term.writeln(message.data);
          if (typeof message.exitCode === 'number' && message.exitCode !== 0) {
            term.writeln(`[exit ${message.exitCode}]`);
          }
          term.write('$ ');
        } else if (message.type === 'error') {
          term.writeln(`error: ${message.message ?? 'command failed'}`);
          term.write('$ ');
        } else if (message.type === 'expired') {
          term.writeln('session expired');
        }
      };
      socket.onerror = () => {
        term.writeln('connection error');
      };
      term.onData((data) => {
        if (data === '\r') {
          const command = buffer.trim();
          buffer = '';
          if (!command) {
            term.write('\r\n$ ');
            return;
          }
          term.write('\r\n');
          socket.send(JSON.stringify({ type: 'input', data: command }));
          return;
        }
        if (data === '\u007f') {
          if (buffer.length > 0) {
            buffer = buffer.slice(0, -1);
            term.write('\b \b');
          }
          return;
        }
        if (data >= ' ' || data === '\t') {
          buffer += data;
          term.write(data);
        }
      });
      const resize = () => {
        fit.fit();
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
        }
      };
      const observer = new ResizeObserver(resize);
      observer.observe(terminalHost.current);
      socket.onopen = resize;
      socket.onclose = () => observer.disconnect();
      terminalRef.current = { socket, term, fit, session };
    } catch (error) {
      setTerminalError(errorText(locale, error));
    }
  }

  const latest = metrics[metrics.length - 1];
  const cpuValues = metrics.map((item) => item.cpuPercent);
  const memoryValues = metrics.map((item) =>
    Number(item.memoryLimitBytes) > 0
      ? (Number(item.memoryBytes) / Number(item.memoryLimitBytes)) * 100
      : 0,
  );

  return (
    <>
      <Card>
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t('serviceDetail.observability')}</CardTitle>
            <p className="mt-1 text-xs text-ink-muted">{t('serviceDetail.observabilityDesc')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canManage ? (
              <Button
                size="sm"
                variant="secondary"
                loading={logsBusy}
                onClick={() => void fetchLogs()}
              >
                <RefreshCw />
                {t('serviceDetail.fetchLogs')}
              </Button>
            ) : null}
            {canManage ? (
              <Button
                size="sm"
                variant="secondary"
                loading={metricsBusy}
                onClick={() => void fetchMetrics()}
              >
                <Activity />
                {t('serviceDetail.sampleMetrics')}
              </Button>
            ) : null}
            {canManage ? (
              <Button size="sm" onClick={() => void openTerminal()}>
                <TerminalSquare />
                {t('serviceDetail.openTerminal')}
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pt-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-soft">{t('serviceDetail.cpu')}</p>
                <p className="text-sm font-semibold text-ink">
                  {latest ? `${latest.cpuPercent.toFixed(1)}%` : '—'}
                </p>
              </div>
              <Sparkline values={cpuValues} max={100} />
            </div>
            <div className="rounded-lg border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-soft">{t('serviceDetail.memory')}</p>
                <p className="text-sm font-semibold text-ink">
                  {latest ? formatBytes(Number(latest.memoryBytes), locale) : '—'}
                </p>
              </div>
              <Sparkline values={memoryValues} max={100} />
            </div>
          </div>
          {metricsError ? <Alert variant="danger">{metricsError}</Alert> : null}
          {metrics.length === 0 ? (
            <p className="text-[11px] text-ink-muted">{t('serviceDetail.noMetrics')}</p>
          ) : null}

          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-medium text-ink">{t('serviceDetail.logs')}</p>
              <div className="flex flex-wrap gap-2">
                <Input
                  value={logQuery}
                  onChange={(event) => setLogQuery(event.target.value)}
                  placeholder={t('serviceDetail.searchLogs')}
                  className="h-9 w-48 text-xs"
                  dir="ltr"
                />
                <Button size="sm" variant="ghost" onClick={() => void loadLogs(logQuery.trim())}>
                  <Search />
                  {t('common.search')}
                </Button>
                <Button size="sm" variant="ghost" onClick={downloadLogs}>
                  <Download />
                  {t('serviceDetail.downloadLogs')}
                </Button>
              </div>
            </div>
            {logsError ? <Alert variant="danger">{logsError}</Alert> : null}
            {logs.length === 0 ? (
              <EmptyState
                icon={Play}
                title={t('serviceDetail.noLogs')}
                description={t('serviceDetail.noLogsDesc')}
                className="border-0 bg-transparent px-0 py-4"
              />
            ) : (
              <pre
                dir="ltr"
                className="max-h-72 overflow-auto rounded-lg border border-line bg-surface-muted p-3 font-mono text-[11px] leading-5 text-ink-soft"
              >
                {logs
                  .map(
                    (item) =>
                      `${new Date(item.loggedAt).toISOString()} ${item.stream === 'STDERR' ? '!' : '·'} ${item.line}`,
                  )
                  .join('\n')}
              </pre>
            )}
            {logs.length > 0 ? (
              <p className="text-[11px] text-ink-muted">
                {t('serviceDetail.lastLog', {
                  when: formatRelativeTime(logs[logs.length - 1].loggedAt, locale),
                })}
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={terminalOpen}
        onClose={() => void closeTerminal()}
        title={t('serviceDetail.terminal')}
        description={t('serviceDetail.terminalDesc')}
        closeLabel={t('common.close')}
        size="lg"
        footer={
          <Button variant="ghost" onClick={() => void closeTerminal()}>
            {t('common.close')}
          </Button>
        }
      >
        {terminalError ? (
          <Alert variant="danger" className="mb-3">
            {terminalError}
          </Alert>
        ) : null}
        <div ref={terminalHost} className="min-h-80 overflow-hidden rounded-lg bg-[#0b1020] p-2" />
      </Dialog>
    </>
  );
}
