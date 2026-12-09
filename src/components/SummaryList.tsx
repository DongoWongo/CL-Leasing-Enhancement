import { useEffect, useMemo, useState } from 'react';
import {
  Badge, Button, Dropdown, Input, Link, MessageBar, MessageBarBody, Option, Skeleton, SkeletonItem, Table, TableBody,
  TableCell, TableHeader, TableHeaderCell, TableRow, makeStyles, mergeClasses, tokens,
} from '@fluentui/react-components';
import { DismissRegular, FilterDismissRegular, SearchRegular } from '@fluentui/react-icons';
import { LeaseRow, ListKind } from '../data/types';
import { ExportTable } from '../export';
import { Highlight } from './Highlight';
import { softBorder } from './softBorder';

/* Landing-card lists: one row per tenant, building or country, counted from the lease rows
   (after the country filter, so "Singapore" shows each tenant's Singapore numbers). */

type ColKey = 'name' | 'country' | 'tenants' | 'buildings' | 'countries' | 'leases';

interface Item {
  id: string | null;
  name: string;
  country: string;
  tenants: number;
  buildings: number;
  countries: number;
  leases: number;
}

export const LIST_TITLES: Record<ListKind, string> = { tenants: 'All tenants', buildings: 'All buildings', countries: 'All countries' };

const CONFIG: Record<ListKind, { name: string; one: string; many: string; cols: ColKey[] }> = {
  tenants: { name: 'Tenant', one: 'tenant', many: 'tenants', cols: ['name', 'buildings', 'countries', 'leases'] },
  buildings: { name: 'Building', one: 'building', many: 'buildings', cols: ['name', 'country', 'tenants', 'leases'] },
  countries: { name: 'Country', one: 'country', many: 'countries', cols: ['name', 'buildings', 'tenants', 'leases'] },
};

const WIDTH: Record<ColKey, number> = { name: 40, country: 18, tenants: 12, buildings: 12, countries: 12, leases: 14 };

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0 },
  head: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px' },
  title: { fontSize: tokens.fontSizeBase500, fontWeight: tokens.fontWeightSemibold, color: tokens.colorNeutralForeground1 },
  stats: { display: 'flex', flexWrap: 'wrap', gap: '6px' },
  stat: { fontVariantNumeric: 'tabular-nums' },
  spacer: { flexGrow: 1 },
  filters: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '10px' },
  filter: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '180px', flex: '1 1 180px', maxWidth: '260px' },
  label: { fontSize: tokens.fontSizeBase200, color: tokens.colorNeutralForeground3 },
  control: { minWidth: 0, width: '100%' },
  tableWrap: { overflowX: 'auto', border: `1px solid ${tokens.colorNeutralStroke2}`, borderRadius: tokens.borderRadiusLarge },
  table: { minWidth: '560px', tableLayout: 'fixed' },
  th: { fontWeight: tokens.fontWeightSemibold, backgroundColor: tokens.colorNeutralBackground2 },
  thNum: { width: '130px' },
  cell: { overflowWrap: 'anywhere', paddingTop: '3px', paddingBottom: '3px', color: tokens.colorNeutralForeground1 },
  num: { fontVariantNumeric: 'tabular-nums' },
  muted: { color: tokens.colorNeutralForeground3 },
  footer: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  empty: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', padding: '48px 16px', textAlign: 'center', color: tokens.colorNeutralForeground3 },
  emptyIcon: { fontSize: '40px', color: tokens.colorNeutralForeground4 },
  emptyTitle: { fontSize: tokens.fontSizeBase400, fontWeight: tokens.fontWeightSemibold, color: tokens.colorNeutralForeground1 },
});

interface Props {
  list: ListKind;
  rows: LeaseRow[] | null;
  truncated: boolean;
  includeInactive: boolean;
  /** Buttons shown at the right of the header (Export to Excel). */
  actions?: React.ReactNode;
  /** A tenant, building or country was picked: show its leases. */
  onPick: (list: ListKind, id: string, name: string) => void;
  onView: (t: ExportTable) => void;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-SG')} ${n === 1 ? one : many}`;
const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b));
const value = (i: Item, k: ColKey): string | number => (k === 'name' ? i.name : k === 'country' ? i.country : i[k]);

function summarise(rows: LeaseRow[], list: ListKind): Item[] {
  const groups = new Map<string, { item: Item; t: Set<string>; b: Set<string>; c: Set<string> }>();
  for (const r of rows) {
    const [id, name] =
      list === 'tenants' ? [r.tenantId, r.tenantName] : list === 'buildings' ? [r.buildingId, r.buildingName] : [r.countryId, r.countryName];
    const key = id ?? `~${name}`;
    let g = groups.get(key);
    if (!g) {
      g = { item: { id, name, country: r.countryName, tenants: 0, buildings: 0, countries: 0, leases: 0 }, t: new Set(), b: new Set(), c: new Set() };
      groups.set(key, g);
    }
    if (r.tenantId) g.t.add(r.tenantId);
    if (r.buildingId) g.b.add(r.buildingId);
    if (r.countryId) g.c.add(r.countryId);
    g.item.leases++;
  }
  return [...groups.values()].map(({ item, t, b, c }) => ({ ...item, tenants: t.size, buildings: b.size, countries: c.size }));
}

export function SummaryList({ list, rows, truncated, includeInactive, actions, onPick, onView }: Props) {
  const s = useStyles();
  const cfg = CONFIG[list];
  const [name, setName] = useState('');
  const [fCountry, setFCountry] = useState<string[]>([]);
  const [sort, setSort] = useState<{ col: ColKey; dir: 'ascending' | 'descending' }>({ col: 'name', dir: 'ascending' });

  const all = useMemo(() => rows ?? [], [rows]);
  const countryOptions = useMemo(() => uniq(all.map((r) => r.countryName)), [all]);
  const term = name.trim();

  const everything = useMemo(() => summarise(all, list), [all, list]);
  const items = useMemo(() => {
    const leases = fCountry.length ? all.filter((r) => fCountry.includes(r.countryName)) : all;
    const lower = term.toLowerCase();
    return summarise(leases, list).filter((i) => !lower || i.name.toLowerCase().includes(lower));
  }, [all, fCountry, term, list]);

  const sorted = useMemo(() => {
    const m = sort.dir === 'ascending' ? 1 : -1;
    return [...items].sort((a, b) => {
      const va = value(a, sort.col);
      const vb = value(b, sort.col);
      const c = typeof va === 'number' ? va - (vb as number) : va.localeCompare(String(vb), undefined, { numeric: true });
      return c * m || a.name.localeCompare(b.name);
    });
  }, [items, sort]);

  const leaseLabel = includeInactive ? 'Leases' : 'Active leases';
  const label = (k: ColKey) => (k === 'name' ? cfg.name : k === 'leases' ? leaseLabel : k[0].toUpperCase() + k.slice(1));
  const filters = [term ? `Name contains: ${term}` : '', fCountry.length ? `Country: ${fCountry.join(', ')}` : ''].filter(Boolean).join('; ');

  useEffect(
    () =>
      onView({
        title: LIST_TITLES[list],
        filters,
        columns: cfg.cols.map((k) => ({ label: label(k), width: WIDTH[k] })),
        rows: sorted.map((i) => cfg.cols.map((k) => value(i, k))),
      }),
    // `cfg` and `label` follow from `list` and `includeInactive`.
    [sorted, filters, list, includeInactive, onView],
  );

  const toggleSort = (col: ColKey) =>
    setSort((p) =>
      p.col === col
        ? { col, dir: p.dir === 'ascending' ? 'descending' : 'ascending' }
        : { col, dir: col === 'name' || col === 'country' ? 'ascending' : 'descending' },
    );

  const hasFilters = Boolean(term) || fCountry.length > 0;
  const leaseCount = items.reduce((n, i) => n + i.leases, 0);
  const showCountryFilter = list !== 'countries' && (!rows || countryOptions.length > 1);

  return (
    <div className={s.root}>
      <div className={s.head}>
        <span className={s.title}>{LIST_TITLES[list]}</span>
        <div className={s.stats}>
          {rows && (
            <>
              <Badge appearance="outline" color="informative" className={s.stat}>{plural(items.length, cfg.one, cfg.many)}</Badge>
              <Badge appearance="outline" color="informative" className={s.stat}>
                {plural(leaseCount, includeInactive ? 'lease' : 'active lease', includeInactive ? 'leases' : 'active leases')}
              </Badge>
            </>
          )}
        </div>
        <span className={s.spacer} />
        {actions}
      </div>

      <div className={s.filters}>
        <div className={s.filter}>
          <span className={s.label} id={`n-${list}`}>Name</span>
          <Input
            className={s.control}
            style={softBorder}
            aria-labelledby={`n-${list}`}
            placeholder={`Filter ${cfg.many}`}
            value={name}
            onChange={(_, d) => setName(d.value)}
            contentBefore={<SearchRegular />}
            contentAfter={name ? <Button appearance="transparent" size="small" icon={<DismissRegular />} aria-label="Clear name filter" onClick={() => setName('')} /> : undefined}
            disabled={!rows}
          />
        </div>
        {showCountryFilter && (
          <div className={s.filter}>
            <span className={s.label} id={`c-${list}`}>Countries</span>
            <Dropdown
              className={s.control}
              style={softBorder}
              aria-labelledby={`c-${list}`}
              multiselect
              placeholder="All countries"
              selectedOptions={fCountry}
              value={fCountry.length === 0 ? '' : fCountry.length === 1 ? fCountry[0] : `${fCountry.length} selected`}
              onOptionSelect={(_, d) => setFCountry(d.selectedOptions)}
              disabled={!rows}
            >
              {countryOptions.map((o) => <Option key={o}>{o}</Option>)}
            </Dropdown>
          </div>
        )}
        {hasFilters && (
          <Button appearance="subtle" icon={<FilterDismissRegular />} onClick={() => { setName(''); setFCountry([]); }}>
            Clear filters
          </Button>
        )}
      </div>

      {truncated && (
        <MessageBar intent="warning">
          <MessageBarBody>Only {all.length.toLocaleString('en-SG')} leases could be loaded and there may be more, so counts may be too low.</MessageBarBody>
        </MessageBar>
      )}

      {rows && items.length === 0 ? (
        <div className={s.empty}>
          <SearchRegular className={s.emptyIcon} />
          <span className={s.emptyTitle}>No {cfg.many} found</span>
          <span>{everything.length ? `No ${cfg.many} match the filters.` : `No ${includeInactive ? '' : 'active '}leases found.`}</span>
        </div>
      ) : (
        <div className={s.tableWrap}>
          <Table className={s.table} sortable size="small" aria-label={LIST_TITLES[list]}>
            <TableHeader>
              <TableRow>
                {cfg.cols.map((k) => (
                  <TableHeaderCell
                    key={k}
                    className={mergeClasses(s.th, k !== 'name' && k !== 'country' && s.thNum)}
                    style={k === 'country' ? { width: '180px' } : undefined}
                    sortDirection={sort.col === k ? sort.dir : undefined}
                    onClick={() => toggleSort(k)}
                  >
                    {label(k)}
                  </TableHeaderCell>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {!rows
                ? [0, 1, 2, 3, 4, 5].map((i) => (
                    <TableRow key={i}>
                      {cfg.cols.map((k) => (
                        <TableCell key={k}><Skeleton><SkeletonItem size={12} /></Skeleton></TableCell>
                      ))}
                    </TableRow>
                  ))
                : sorted.map((i) => (
                    <TableRow key={i.id ?? `~${i.name}`}>
                      {cfg.cols.map((k) => (
                        <TableCell key={k} className={s.cell}>
                          {k === 'name' ? (
                            i.id ? (
                              <Link onClick={() => onPick(list, i.id!, i.name)}><Highlight text={i.name} term={term} /></Link>
                            ) : (
                              <span className={s.muted}>{i.name}</span>
                            )
                          ) : k === 'country' ? (
                            i.country
                          ) : (
                            <span className={s.num}>{(value(i, k) as number).toLocaleString('en-SG')}</span>
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        </div>
      )}

      <div className={s.footer}>
        Rows: {rows ? items.length.toLocaleString('en-SG') : '…'}
        {hasFilters && rows ? ` of ${everything.length.toLocaleString('en-SG')}` : ''}
        {rows ? ` · Select a ${cfg.one} to see its leases.` : ''}
      </div>
    </div>
  );
}
