import { useEffect, useMemo, useState } from 'react';
import {
  Badge, Button, Dropdown, Link, MessageBar, MessageBarBody, Option, Skeleton, SkeletonItem, Table, TableBody, TableCell,
  TableHeader, TableHeaderCell, TableRow, makeStyles, mergeClasses, tokens,
} from '@fluentui/react-components';
import { ChevronDownRegular, ChevronRightRegular, FilterDismissRegular, SearchRegular } from '@fluentui/react-icons';
import { LeaseRow, RecordKind, SearchQuery } from '../data/types';
import { ExportTable, leaseTable } from '../export';
import { Highlight } from './Highlight';
import { softBorder } from './softBorder';

type ColKey = 'tenant' | 'building' | 'country' | 'units' | 'leaseRef' | 'status';
type GroupKey = 'none' | 'tenant' | 'country' | 'building';

const COLS: { key: ColKey; label: string; width: string }[] = [
  { key: 'tenant', label: 'Tenant', width: '30%' },
  { key: 'building', label: 'Building', width: '22%' },
  { key: 'country', label: 'Country', width: '12%' },
  { key: 'units', label: 'Units', width: '16%' },
  { key: 'leaseRef', label: 'Lease Ref No.', width: '12%' },
  { key: 'status', label: 'Status', width: '8%' },
];

const GROUPS: { key: GroupKey; label: string }[] = [
  { key: 'none', label: 'No grouping' },
  { key: 'tenant', label: 'Tenant' },
  { key: 'country', label: 'Country' },
  { key: 'building', label: 'Building' },
];

const value = (r: LeaseRow, k: ColKey): string => {
  switch (k) {
    case 'tenant': return r.tenantName;
    case 'building': return r.buildingName;
    case 'country': return r.countryName;
    case 'units': return r.units ?? '';
    case 'leaseRef': return r.leaseRef ?? '';
    case 'status': return r.active ? 'Active' : 'Inactive';
  }
};

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0 },
  head: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px' },
  title: { fontSize: tokens.fontSizeBase500, fontWeight: tokens.fontWeightSemibold, color: tokens.colorNeutralForeground1, minWidth: 0, overflowWrap: 'anywhere' },
  stats: { display: 'flex', flexWrap: 'wrap', gap: '6px' },
  stat: { fontVariantNumeric: 'tabular-nums' },
  spacer: { flexGrow: 1 },
  filters: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '10px' },
  filter: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '180px', flex: '1 1 180px', maxWidth: '260px' },
  label: { fontSize: tokens.fontSizeBase200, color: tokens.colorNeutralForeground3 },
  dd: { minWidth: 0, width: '100%' },
  tableWrap: { overflowX: 'auto', border: `1px solid ${tokens.colorNeutralStroke2}`, borderRadius: tokens.borderRadiusLarge },
  table: { minWidth: '760px', tableLayout: 'fixed' },
  th: { fontWeight: tokens.fontWeightSemibold, backgroundColor: tokens.colorNeutralBackground2 },
  groupRow: { backgroundColor: tokens.colorNeutralBackground2, cursor: 'pointer', ':hover': { backgroundColor: tokens.colorNeutralBackground2Hover } },
  groupCell: { fontWeight: tokens.fontWeightSemibold, color: tokens.colorNeutralForeground1 },
  groupInner: { display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 0' },
  count: { color: tokens.colorNeutralForeground3, fontWeight: tokens.fontWeightRegular },
  cell: { overflowWrap: 'anywhere', paddingTop: '3px', paddingBottom: '3px', color: tokens.colorNeutralForeground1 },
  mono: { letterSpacing: '0.01em' },
  muted: { color: tokens.colorNeutralForeground3 },
  footer: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200, gap: '8px', flexWrap: 'wrap' },
  empty: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', padding: '48px 16px', textAlign: 'center', color: tokens.colorNeutralForeground3 },
  emptyIcon: { fontSize: '40px', color: tokens.colorNeutralForeground4 },
  emptyTitle: { fontSize: tokens.fontSizeBase400, fontWeight: tokens.fontWeightSemibold, color: tokens.colorNeutralForeground1 },
});

interface Props {
  query: SearchQuery;
  rows: LeaseRow[] | null;
  truncated: boolean;
  showStatus: boolean;
  /** Buttons shown at the right of the results header (Export to Excel). */
  actions?: React.ReactNode;
  onOpen: (kind: RecordKind, id: string) => void;
  onView: (t: ExportTable) => void;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-SG')} ${n === 1 ? one : many}`;
const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b));
const distinct = (rs: LeaseRow[], k: ColKey) => new Set(rs.map((r) => value(r, k))).size;

export function ResultsPanel({ query, rows, truncated, showStatus, actions, onOpen, onView }: Props) {
  const s = useStyles();
  const [fCountry, setFCountry] = useState<string[]>([]);
  const [fBuilding, setFBuilding] = useState<string[]>([]);
  const [fTenant, setFTenant] = useState<string[]>([]);
  const [sort, setSort] = useState<{ col: ColKey; dir: 'ascending' | 'descending' }>({ col: 'tenant', dir: 'ascending' });
  const [groupBy, setGroupBy] = useState<GroupKey>('none');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const all = useMemo(() => rows ?? [], [rows]);
  const tenantsInResult = useMemo(() => uniq(all.map((r) => r.tenantName)), [all]);

  // New search: reset filters and pick a sensible default grouping.
  useEffect(() => {
    setFCountry([]);
    setFBuilding([]);
    setFTenant([]);
    setCollapsed(new Set());
    if (!rows) return;
    // All leases: thousands of tenants, so group by country instead.
    const order: ('tenant' | 'country')[] = query.kind === 'all' ? ['country'] : ['tenant', 'country'];
    setGroupBy(order.find((k) => distinct(rows, k) > 1) ?? 'none');
  }, [rows, query.kind]);

  const filtered = useMemo(
    () =>
      all.filter(
        (r) =>
          (!fCountry.length || fCountry.includes(r.countryName)) &&
          (!fBuilding.length || fBuilding.includes(r.buildingName)) &&
          (!fTenant.length || fTenant.includes(r.tenantName)),
      ),
    [all, fCountry, fBuilding, fTenant],
  );

  const sorted = useMemo(() => {
    const m = sort.dir === 'ascending' ? 1 : -1;
    const tie: ColKey[] = ['tenant', 'country', 'building', 'leaseRef'];
    return [...filtered].sort((a, b) => {
      for (const k of [sort.col, ...tie]) {
        const c = value(a, k).localeCompare(value(b, k), undefined, { numeric: true });
        if (c) return k === sort.col ? c * m : c;
      }
      return 0;
    });
  }, [filtered, sort]);

  const groups = useMemo(() => {
    if (groupBy === 'none') return [{ key: '', rows: sorted }];
    const m = new Map<string, LeaseRow[]>();
    sorted.forEach((r) => {
      const k = value(r, groupBy);
      m.set(k, [...(m.get(k) ?? []), r]);
    });
    return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([key, rs]) => ({ key, rows: rs }));
  }, [sorted, groupBy]);

  const ordered = useMemo(() => groups.flatMap((g) => g.rows), [groups]);

  const filterLabel = [
    fTenant.length ? `Tenant: ${fTenant.join(', ')}` : '',
    fCountry.length ? `Country: ${fCountry.join(', ')}` : '',
    fBuilding.length ? `Building: ${fBuilding.join(', ')}` : '',
  ].filter(Boolean).join('; ');

  useEffect(() => onView(leaseTable(query.label, ordered, filterLabel)), [query.label, ordered, filterLabel, onView]);

  const singleTenant = new Set(all.map((r) => r.tenantId)).size === 1;
  // Columns that would repeat the same value on every row (already in the title).
  const fixed: ColKey[] = query.kind === 'building' ? ['building', 'country'] : query.kind === 'country' ? ['country'] : [];
  const cols = COLS.filter(
    (c) => (showStatus || c.key !== 'status') && c.key !== groupBy && !(singleTenant && c.key === 'tenant') && !fixed.includes(c.key),
  );
  const count = (f: (r: LeaseRow) => string | null) => new Set(filtered.map(f).filter(Boolean)).size;
  const hasFilters = fCountry.length + fBuilding.length + fTenant.length > 0;
  const term = query.kind === 'text' ? query.text : undefined;
  // Grouping only helps when the results span at least two values.
  const groupOptions = GROUPS.filter(({ key }) => key === 'none' || distinct(all, key) > 1);

  const toggleSort = (col: ColKey) =>
    setSort((p) => ({ col, dir: p.col === col && p.dir === 'ascending' ? 'descending' : 'ascending' }));

  const toggleGroup = (k: string) =>
    setCollapsed((p) => {
      const n = new Set(p);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  // A filter with only one choice can't narrow anything, so it is hidden once results load.
  const multi = (label: string, opts: string[], sel: string[], set: (v: string[]) => void) => (rows && opts.length < 2 ? null : (
    <div className={s.filter}>
      <span className={s.label} id={`f-${label}`}>{label}</span>
      <Dropdown
        className={s.dd}
        style={softBorder}
        aria-labelledby={`f-${label}`}
        multiselect
        placeholder={`All ${label.toLowerCase()}`}
        selectedOptions={sel}
        value={sel.length === 0 ? '' : sel.length === 1 ? sel[0] : `${sel.length} selected`}
        onOptionSelect={(_, d) => set(d.selectedOptions)}
        disabled={!rows}
      >
        {opts.map((o) => <Option key={o}>{o}</Option>)}
      </Dropdown>
    </div>
  ));

  const renderCell = (r: LeaseRow, k: ColKey) => {
    switch (k) {
      case 'tenant':
        return r.tenantId ? (
          <Link onClick={() => onOpen('account', r.tenantId!)}><Highlight text={r.tenantName} term={term} /></Link>
        ) : <span className={s.muted}>{r.tenantName}</span>;
      case 'building':
        return r.buildingId ? (
          <Link onClick={() => onOpen('hsl_property', r.buildingId!)}>{r.buildingName}</Link>
        ) : <span className={s.muted}>{r.buildingName}</span>;
      case 'country':
        return r.countryId ? r.countryName : <span className={s.muted}>{r.countryName}</span>;
      case 'units':
        return r.units ? <span className={s.mono}>{r.units}</span> : <span className={s.muted}>–</span>;
      case 'leaseRef':
        return r.leaseRef ? <span className={s.mono}>{r.leaseRef}</span> : <span className={s.muted}>–</span>;
      case 'status':
        return <Badge appearance="tint" color={r.active ? 'success' : 'informative'} size="small">{r.active ? 'Active' : 'Inactive'}</Badge>;
    }
  };

  return (
    <div className={s.root}>
      <div className={s.head}>
        <span className={s.title}>{query.label}</span>
        <div className={s.stats}>
          {rows && (
            <>
              {!singleTenant && <Badge appearance="outline" color="informative" className={s.stat}>{plural(count((r) => r.tenantId), 'tenant', 'tenants')}</Badge>}
              <Badge appearance="outline" color="informative" className={s.stat}>{plural(count((r) => r.buildingId), 'building', 'buildings')}</Badge>
              <Badge appearance="outline" color="informative" className={s.stat}>{plural(count((r) => r.countryId), 'country', 'countries')}</Badge>
              <Badge appearance="outline" color="informative" className={s.stat}>{plural(filtered.length, 'lease', 'leases')}</Badge>
            </>
          )}
        </div>
        <span className={s.spacer} />
        {actions}
      </div>

      <div className={s.filters}>
        {!singleTenant && multi('Tenants', tenantsInResult, fTenant, setFTenant)}
        {multi('Countries', uniq(all.map((r) => r.countryName)), fCountry, setFCountry)}
        {multi('Buildings', uniq(all.map((r) => r.buildingName)), fBuilding, setFBuilding)}
        {(!rows || groupOptions.length > 1) && (
          <div className={s.filter}>
            <span className={s.label} id="f-group">Group by</span>
            <Dropdown
              className={s.dd}
              style={softBorder}
              aria-labelledby="f-group"
              value={GROUPS.find((g) => g.key === groupBy)!.label}
              selectedOptions={[groupBy]}
              onOptionSelect={(_, d) => {
                setGroupBy(d.optionValue as GroupKey);
                setCollapsed(new Set());
              }}
              disabled={!rows}
            >
              {groupOptions.map((g) => <Option key={g.key} value={g.key}>{g.label}</Option>)}
            </Dropdown>
          </div>
        )}
        {hasFilters && (
          <Button appearance="subtle" icon={<FilterDismissRegular />} onClick={() => { setFCountry([]); setFBuilding([]); setFTenant([]); }}>
            Clear filters
          </Button>
        )}
      </div>

      {truncated && (
        <MessageBar intent="warning">
          <MessageBarBody>Only {all.length.toLocaleString('en-SG')} leases could be loaded and there may be more. Narrow the search to see the rest.</MessageBarBody>
        </MessageBar>
      )}

      {rows && rows.length === 0 ? (
        <div className={s.empty}>
          <SearchRegular className={s.emptyIcon} />
          <span className={s.emptyTitle}>No leases found</span>
          <span>
            {query.kind === 'text' || query.kind === 'tenant'
              ? `No ${showStatus ? '' : 'active '}leases match this tenant. Check the spelling, search part of the name${showStatus ? '' : ', or include inactive leases'}.`
              : `No ${showStatus ? '' : 'active '}leases found.${showStatus ? '' : ' Turn on “Include inactive leases” to see inactive ones.'}`}
          </span>
        </div>
      ) : (
        <div className={s.tableWrap}>
          <Table className={s.table} sortable size="small" aria-label="Tenant leases">
            <TableHeader>
              <TableRow>
                {cols.map((c) => (
                  <TableHeaderCell
                    key={c.key}
                    className={s.th}
                    style={{ width: c.width }}
                    sortDirection={sort.col === c.key ? sort.dir : undefined}
                    onClick={() => toggleSort(c.key)}
                  >
                    {c.label}
                  </TableHeaderCell>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {!rows
                ? [0, 1, 2, 3, 4, 5].map((i) => (
                    <TableRow key={i}>
                      {cols.map((c) => (
                        <TableCell key={c.key}><Skeleton><SkeletonItem size={12} /></Skeleton></TableCell>
                      ))}
                    </TableRow>
                  ))
                : groups.map((g) => (
                    <GroupRows
                      key={g.key || '_'}
                      grouped={groupBy !== 'none'}
                      name={g.key}
                      count={g.rows.length}
                      open={!collapsed.has(g.key)}
                      onToggle={() => toggleGroup(g.key)}
                      colSpan={cols.length}
                      classes={s}
                      term={groupBy === 'tenant' ? term : undefined}
                    >
                      {g.rows.map((r) => (
                        <TableRow key={r.id}>
                          {cols.map((c) => (
                            <TableCell key={c.key} className={s.cell}>{renderCell(r, c.key)}</TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </GroupRows>
                  ))}
            </TableBody>
          </Table>
        </div>
      )}

      <div className={s.footer}>
        <span>Rows: {rows ? filtered.length : '…'}{hasFilters && rows ? ` of ${rows.length}` : ''}</span>
        {groupBy !== 'none' && groups.length > 1 && (
          <span>
            <Link onClick={() => setCollapsed(new Set())}>Expand all</Link>
            {' · '}
            <Link onClick={() => setCollapsed(new Set(groups.map((g) => g.key)))}>Collapse all</Link>
          </span>
        )}
      </div>
    </div>
  );
}

function GroupRows(props: {
  grouped: boolean; name: string; count: number; open: boolean; onToggle: () => void; colSpan: number;
  classes: ReturnType<typeof useStyles>; term?: string; children: React.ReactNode;
}) {
  const { grouped, name, count, open, onToggle, colSpan, classes: s, term, children } = props;
  if (!grouped) return <>{children}</>;
  return (
    <>
      <TableRow
        className={s.groupRow}
        onClick={onToggle}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}
        tabIndex={0}
        aria-expanded={open}
      >
        <TableCell colSpan={colSpan} className={mergeClasses(s.groupCell)}>
          <span className={s.groupInner}>
            {open ? <ChevronDownRegular /> : <ChevronRightRegular />}
            <span><Highlight text={name} term={term} /></span>
            <span className={s.count}>({count})</span>
          </span>
        </TableCell>
      </TableRow>
      {open && children}
    </>
  );
}
