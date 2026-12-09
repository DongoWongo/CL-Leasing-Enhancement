import { Button, Skeleton, SkeletonItem, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import {
  BuildingMultipleRegular, ChevronRightRegular, DocumentBulletListRegular, GlobeRegular, HistoryRegular, PeopleRegular, SearchRegular,
} from '@fluentui/react-icons';
import { ListKind, Overview, SearchQuery } from '../data/types';

/* A plain <button> reset, so cards and bars are keyboard- and screen-reader-friendly. */
const buttonReset = {
  font: 'inherit', color: 'inherit', textAlign: 'left' as const, margin: '0', cursor: 'pointer',
  ':focus-visible': { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: '2px' },
};

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: '24px' },
  kpis: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' },
  kpi: {
    ...buttonReset,
    display: 'flex', flexDirection: 'column', gap: '4px', padding: '14px 16px',
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`, borderRadius: tokens.borderRadiusLarge,
    ':hover': { backgroundColor: tokens.colorNeutralBackground1Hover, border: `1px solid ${tokens.colorNeutralStroke1Hover}` },
  },
  kpiHead: { display: 'flex', alignItems: 'center', gap: '6px', color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  kpiGo: { marginLeft: 'auto', fontSize: '16px', display: 'flex' },
  kpiValue: { fontSize: '28px', lineHeight: '36px', fontWeight: tokens.fontWeightSemibold, fontVariantNumeric: 'tabular-nums', color: tokens.colorNeutralForeground1 },
  cols: { display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)', gap: '24px', '@media (max-width: 760px)': { gridTemplateColumns: 'minmax(0, 1fr)' } },
  section: { display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 },
  bars: { display: 'flex', flexDirection: 'column', gap: '2px' },
  h: { fontSize: tokens.fontSizeBase400, fontWeight: tokens.fontWeightSemibold, color: tokens.colorNeutralForeground1 },
  sub: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  barRow: {
    display: 'grid', gridTemplateColumns: '120px minmax(0, 1fr) 44px', alignItems: 'center', gap: '10px',
    fontSize: tokens.fontSizeBase300, padding: '4px 6px', borderRadius: tokens.borderRadiusMedium,
    backgroundColor: 'transparent', border: 'none', width: '100%', boxSizing: 'border-box',
  },
  barLink: { ...buttonReset, ':hover': { backgroundColor: tokens.colorNeutralBackground1Hover } },
  barName: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: tokens.colorNeutralForeground2 },
  track: { height: '8px', borderRadius: '4px', backgroundColor: tokens.colorNeutralBackground4, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: '4px', backgroundColor: tokens.colorBrandBackground },
  barNum: { textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: tokens.colorNeutralForeground1 },
  recent: { display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'stretch' },
  recentBtn: { justifyContent: 'flex-start', fontWeight: tokens.fontWeightRegular, minWidth: 0 },
  recentText: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  empty: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase300, lineHeight: '20px' },
});

interface Props {
  overview: Overview | null;
  recent: SearchQuery[];
  onSearch: (q: SearchQuery) => void;
  /** A card was clicked: open that list ('leases' = every active lease). */
  onOpen: (target: ListKind | 'leases') => void;
}

const RECENT_ICONS: Record<SearchQuery['kind'], JSX.Element> = {
  tenant: <PeopleRegular />,
  text: <SearchRegular />,
  building: <BuildingMultipleRegular />,
  country: <GlobeRegular />,
  all: <DocumentBulletListRegular />,
};

export function OverviewPanel({ overview, recent, onSearch, onOpen }: Props) {
  const s = useStyles();
  const kpis: { target: ListKind | 'leases'; label: string; icon: JSX.Element; value?: number }[] = [
    { target: 'tenants', label: 'Tenants', icon: <PeopleRegular />, value: overview?.tenants },
    { target: 'buildings', label: 'Buildings', icon: <BuildingMultipleRegular />, value: overview?.buildings },
    { target: 'countries', label: 'Countries', icon: <GlobeRegular />, value: overview?.countries },
    { target: 'leases', label: 'Active leases', icon: <DocumentBulletListRegular />, value: overview?.activeLeases },
  ];
  const max = Math.max(1, ...(overview?.byCountry.map((c) => c.leases) ?? [1]));

  return (
    <div className={s.root}>
      <div className={s.kpis} aria-label="Portfolio totals, active leases across all business units">
        {kpis.map((k) => (
          <button key={k.label} type="button" className={s.kpi} onClick={() => onOpen(k.target)} aria-label={`View ${k.label.toLowerCase()}`}>
            <span className={s.kpiHead}>
              {k.icon}
              {k.label}
              <span className={s.kpiGo}><ChevronRightRegular /></span>
            </span>
            {overview ? (
              <span className={s.kpiValue}>{k.value!.toLocaleString('en-SG')}</span>
            ) : (
              <Skeleton aria-label="Loading"><SkeletonItem style={{ height: 36, width: 80 }} /></Skeleton>
            )}
          </button>
        ))}
      </div>

      <div className={s.cols}>
        <section className={s.section}>
          <div>
            <div className={s.h}>Active leases by country</div>
            <div className={s.sub}>All business units. Select a country to see its leases.</div>
          </div>
          <div className={s.bars}>
            {overview
              ? overview.byCountry.map((c) => {
                  const inner = (
                    <>
                      <span className={s.barName} title={c.name}>{c.name}</span>
                      <span className={s.track}><span className={s.bar} style={{ width: `${(c.leases / max) * 100}%`, display: 'block' }} /></span>
                      <span className={s.barNum}>{c.leases.toLocaleString('en-SG')}</span>
                    </>
                  );
                  return c.id ? (
                    <button
                      key={c.id}
                      type="button"
                      className={mergeClasses(s.barRow, s.barLink)}
                      onClick={() => onSearch({ kind: 'country', id: c.id!, label: c.name })}
                    >
                      {inner}
                    </button>
                  ) : (
                    <div key={`~${c.name}`} className={s.barRow}>{inner}</div>
                  );
                })
              : [0, 1, 2, 3].map((i) => (
                  <Skeleton key={i}><SkeletonItem style={{ height: 14 }} /></Skeleton>
                ))}
          </div>
        </section>

        <section className={s.section}>
          <div className={s.h}>Recent searches</div>
          {recent.length ? (
            <div className={s.recent}>
              {recent.map((q, i) => (
                <Button key={i} appearance="subtle" className={s.recentBtn} icon={RECENT_ICONS[q.kind]} onClick={() => onSearch(q)}>
                  <span className={s.recentText}>{q.label}</span>
                </Button>
              ))}
            </div>
          ) : (
            <Text className={s.empty}>
              <HistoryRegular style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
              Your recent searches will appear here. Tip: search part of a name to see every company in a group across
              countries, or select a card above to browse all tenants, buildings or countries.
            </Text>
          )}
        </section>
      </div>
    </div>
  );
}
