import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Badge, Button, Link, MessageBar, MessageBarBody, MessageBarTitle, Switch, Toast, ToastBody, ToastTitle, Toaster, Toolbar,
  ToolbarButton, ToolbarDivider, Tooltip, makeStyles, tokens, useId, useToastController,
} from '@fluentui/react-components';
import { ArrowClockwiseRegular, ArrowLeftRegular, DocumentTableRegular, HomeRegular } from '@fluentui/react-icons';
import {
  ALL_LEASES, DataError, DataSource, LeaseRow, ListKind, Overview, RecordKind, SearchQuery, SearchResult, queryKey,
} from './data/types';
import { TenantSearch } from './components/TenantSearch';
import { OverviewPanel } from './components/OverviewPanel';
import { ResultsPanel } from './components/ResultsPanel';
import { LIST_TITLES, SummaryList } from './components/SummaryList';
import { ExportTable, buildWorkbook, downloadBlob, exportFileName } from './export';

const useStyles = makeStyles({
  page: {
    display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box', minHeight: '100vh',
    paddingTop: '12px', paddingBottom: '16px',
    paddingLeft: 'max(16px, env(safe-area-inset-left, 0px))', paddingRight: 'max(16px, env(safe-area-inset-right, 0px))',
    backgroundColor: tokens.colorNeutralBackground3, color: tokens.colorNeutralForeground1,
  },
  bar: {
    display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px', padding: '2px 8px',
    backgroundColor: tokens.colorNeutralBackground1, borderRadius: tokens.borderRadiusLarge, boxShadow: tokens.shadow2,
  },
  toolbar: { flexWrap: 'wrap' },
  spacer: { flexGrow: 1 },
  card: {
    display: 'flex', flexDirection: 'column', gap: '20px', padding: '20px 24px 18px',
    backgroundColor: tokens.colorNeutralBackground1, borderRadius: tokens.borderRadiusLarge, boxShadow: tokens.shadow2, minWidth: 0,
    '@media (max-width: 600px)': { padding: '16px 14px' },
  },
  intro: { display: 'flex', flexDirection: 'column', gap: '4px' },
  h1: { margin: 0, fontSize: tokens.fontSizeBase600, lineHeight: tokens.lineHeightBase600, fontWeight: tokens.fontWeightSemibold, color: tokens.colorNeutralForeground1 },
  lede: { margin: 0, color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase300, maxWidth: '72ch' },
  rule: { height: '1px', backgroundColor: tokens.colorNeutralStroke2, border: 0, margin: 0 },
  back: { alignSelf: 'flex-start', marginBottom: '-12px', paddingLeft: 0 },
});

/** What the main area shows (null = landing view). `list` shows a summary list built from all leases;
    `from` remembers the list a drill-down came from, for the Back button. */
type Screen = { query: SearchQuery; list?: ListKind; from?: ListKind };

const RECENT_KEY = 'cl_tenantsummary.recent';
const RECENT_KINDS = ['tenant', 'text', 'building', 'country'];

function loadRecent(): SearchQuery[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((q) => RECENT_KINDS.includes(q?.kind) && typeof q.label === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecent(list: SearchQuery[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
}

export function App({ source }: { source: DataSource }) {
  const s = useStyles();
  const toasterId = useId('toaster');
  const { dispatchToast } = useToastController(toasterId);

  const [includeInactive, setIncludeInactive] = useState(false);
  const [text, setText] = useState('');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [rows, setRows] = useState<LeaseRow[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<DataError | null>(null);
  const [recent, setRecent] = useState<SearchQuery[]>(loadRecent);
  const [canExport, setCanExport] = useState(true);
  const [exporting, setExporting] = useState(false);
  const view = useRef<ExportTable | null>(null);
  const req = useRef(0);
  // All leases are loaded once (per active/inactive setting) and reused by every list; Refresh clears it.
  const cache = useRef(new Map<string, SearchResult>());

  const notify = useCallback(
    (title: string, body?: string, intent: 'success' | 'info' | 'error' = 'success') =>
      dispatchToast(
        <Toast>
          <ToastTitle>{title}</ToastTitle>
          {body && <ToastBody>{body}</ToastBody>}
        </Toast>,
        { intent, position: 'bottom-end', timeout: 5000 },
      ),
    [dispatchToast],
  );

  const loadOverview = useCallback(async () => {
    setOverview(null);
    try {
      setOverview(await source.getOverview());
    } catch (e) {
      setError(e instanceof DataError ? e : new DataError('other', String(e)));
    }
  }, [source]);

  useEffect(() => {
    loadOverview();
    source.canExport().then(setCanExport);
  }, [loadOverview, source]);

  const load = useCallback(
    async (q: SearchQuery, inactive: boolean) => {
      const id = ++req.current;
      setRows(null);
      setError(null);
      const key = q.kind === 'all' ? `all:${inactive}` : '';
      try {
        let res = key ? cache.current.get(key) : undefined;
        if (!res) {
          res = await source.search(q, inactive);
          if (key) cache.current.set(key, res);
        }
        if (id !== req.current) return;
        setRows(res.rows);
        setTruncated(res.truncated);
      } catch (e) {
        if (id !== req.current) return;
        setError(e instanceof DataError ? e : new DataError('other', String(e)));
        setRows([]);
      }
    },
    [source],
  );

  const show = useCallback(
    (next: Screen) => {
      setScreen(next);
      load(next.query, includeInactive);
    },
    [load, includeInactive],
  );

  /** Show the leases for a query (search box, recent search, country bar or drill-down). */
  const onSearch = useCallback(
    (q: SearchQuery, from?: ListKind) => {
      setText(q.kind === 'tenant' ? q.label : q.kind === 'text' ? q.text : '');
      show({ query: q, from });
      if (q.kind === 'all') return;
      setRecent((prev) => {
        const next = [q, ...prev.filter((p) => queryKey(p) !== queryKey(q))].slice(0, 6);
        saveRecent(next);
        return next;
      });
    },
    [show],
  );

  const openList = (target: ListKind | 'leases') => {
    setText('');
    show(target === 'leases' ? { query: ALL_LEASES } : { query: ALL_LEASES, list: target });
  };

  const onPick = useCallback(
    (list: ListKind, id: string, name: string) =>
      onSearch(
        list === 'tenants'
          ? { kind: 'tenant', tenantId: id, label: name }
          : { kind: list === 'buildings' ? 'building' : 'country', id, label: name },
        list,
      ),
    [onSearch],
  );

  const onToggleInactive = (v: boolean) => {
    setIncludeInactive(v);
    if (screen) load(screen.query, v);
  };

  const onRefresh = () => {
    cache.current.clear();
    if (screen) load(screen.query, includeInactive);
    else loadOverview();
  };

  /** Back to the landing view: drops the current search (recent searches are kept). */
  const onHome = () => {
    req.current++;
    setText('');
    setScreen(null);
    setRows(null);
    setError(null);
  };

  const onOpen = (kind: RecordKind, id: string) => source.openRecord(kind, id);

  const onView = useCallback((t: ExportTable) => {
    view.current = t;
  }, []);

  async function onExport() {
    const table = view.current;
    if (!screen || !table || !table.rows.length) return;
    setExporting(true);
    try {
      const fileName = exportFileName(screen.query.kind === 'text' ? screen.query.text : table.title);
      const blob = await buildWorkbook(table, { includeInactive, exportedBy: source.userName() });
      downloadBlob(blob, fileName);
      notify('Exported to Excel', `${table.rows.length} rows saved as “${fileName}”.`);
    } catch (e) {
      notify('Export failed', String((e as Error)?.message ?? e), 'error');
    } finally {
      setExporting(false);
    }
  }

  const exportDisabled = !screen || !rows || rows.length === 0 || !canExport || exporting;
  const exportButton = (
    <Button icon={<DocumentTableRegular />} disabled={exportDisabled} onClick={onExport}>
      Export to Excel
    </Button>
  );
  const exportAction = canExport ? exportButton : (
    <Tooltip content="Your security role doesn't include exporting to Excel." relationship="description">
      <span>{exportButton}</span>
    </Tooltip>
  );

  return (
    <div className={s.page}>
      <div className={s.bar}>
        <Toolbar aria-label="Tenant Summary commands" className={s.toolbar} size="medium">
          <ToolbarButton icon={<HomeRegular />} disabled={!screen} onClick={onHome}>Home</ToolbarButton>
          <ToolbarDivider />
          <ToolbarButton icon={<ArrowClockwiseRegular />} onClick={onRefresh}>Refresh</ToolbarButton>
          <ToolbarDivider />
          <Switch label="Include inactive leases" checked={includeInactive} onChange={(_, d) => onToggleInactive(d.checked)} />
        </Toolbar>
        <span className={s.spacer} />
        {source.badge && (
          <Tooltip content="Local development: live data through the dev server, using your own permissions." relationship="description">
            <Badge appearance="tint" color="brand">{source.badge}</Badge>
          </Tooltip>
        )}
      </div>

      <main className={s.card}>
        <div className={s.intro}>
          <h1 className={s.h1}>Tenant Summary</h1>
          <p className={s.lede}>Find every building, unit and country a tenant leases, across all business units.</p>
        </div>

        <TenantSearch
          source={source}
          text={text}
          onTextChange={setText}
          includeInactive={includeInactive}
          onSearch={onSearch}
          onBrowse={() => openList('tenants')}
          autoFocus
        />

        {error && (
          <MessageBar intent={error.kind === 'forbidden' ? 'warning' : 'error'}>
            <MessageBarBody>
              {error.kind === 'forbidden' ? (
                <>
                  <MessageBarTitle>You don't have access to Tenant Summary.</MessageBarTitle>
                  Ask your CRM administrator to add Tenant Summary read access to your security role.
                </>
              ) : (
                <>
                  <MessageBarTitle>Something went wrong loading Tenant Summary.</MessageBarTitle>
                  {error.message} <Link onClick={onRefresh}>Try again</Link>
                </>
              )}
            </MessageBarBody>
          </MessageBar>
        )}

        <hr className={s.rule} />

        {screen?.from && (
          <Button
            appearance="transparent"
            icon={<ArrowLeftRegular />}
            className={s.back}
            onClick={() => {
              setText('');
              show({ query: ALL_LEASES, list: screen.from });
            }}
          >
            Back to {LIST_TITLES[screen.from].toLowerCase()}
          </Button>
        )}

        {!screen ? (
          <OverviewPanel overview={overview} recent={recent} onSearch={onSearch} onOpen={openList} />
        ) : screen.list ? (
          <SummaryList
            key={screen.list}
            list={screen.list}
            rows={rows}
            truncated={truncated}
            includeInactive={includeInactive}
            actions={exportAction}
            onPick={onPick}
            onView={onView}
          />
        ) : (
          <ResultsPanel
            key={queryKey(screen.query)}
            query={screen.query}
            rows={rows}
            truncated={truncated}
            showStatus={includeInactive}
            actions={exportAction}
            onOpen={onOpen}
            onView={onView}
          />
        )}
      </main>
      <Toaster toasterId={toasterId} />
    </div>
  );
}
