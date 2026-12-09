import { useEffect, useId, useRef, useState } from 'react';
import { Button, Input, Spinner, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { DismissRegular, PeopleRegular, SearchRegular } from '@fluentui/react-icons';
import { DataSource, SearchQuery, TenantSuggestion } from '../data/types';
import { Highlight } from './Highlight';
import { softBorder } from './softBorder';

const useStyles = makeStyles({
  wrap: { position: 'relative', display: 'flex', gap: '8px', alignItems: 'stretch', maxWidth: '760px', width: '100%' },
  field: { position: 'relative', flexGrow: 1, minWidth: 0 },
  input: { width: '100%' },
  list: {
    position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 10,
    backgroundColor: tokens.colorNeutralBackground1, borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow16, padding: '4px', margin: 0, listStyle: 'none', maxHeight: '360px', overflowY: 'auto',
  },
  option: {
    display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: tokens.borderRadiusMedium,
    cursor: 'pointer', color: tokens.colorNeutralForeground1,
  },
  active: { backgroundColor: tokens.colorNeutralBackground1Hover },
  icon: { color: tokens.colorNeutralForeground3, flexShrink: 0, fontSize: '16px', display: 'flex' },
  name: { flexGrow: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  meta: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200, whiteSpace: 'nowrap' },
  allText: { fontWeight: tokens.fontWeightSemibold },
  divider: { height: '1px', backgroundColor: tokens.colorNeutralStroke2, margin: '4px 6px' },
  hint: { padding: '8px 10px', color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
});

interface Props {
  source: DataSource;
  text: string;
  onTextChange: (t: string) => void;
  includeInactive: boolean;
  onSearch: (q: SearchQuery) => void;
  /** Enter (or Search) on an empty box: list all tenants. */
  onBrowse: () => void;
  autoFocus?: boolean;
}

const MAX_SUGGESTIONS = 8;

export function TenantSearch({ source, text, onTextChange: setText, includeInactive, onSearch, onBrowse, autoFocus }: Props) {
  const s = useStyles();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<TenantSuggestion[]>([]);
  const [total, setTotal] = useState(0);
  const [active, setActive] = useState(0);
  const reqId = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmed = text.trim();
  const canSearch = trimmed.length >= 2;

  useEffect(() => {
    if (!canSearch) {
      setItems([]);
      setTotal(0);
      return;
    }
    const id = ++reqId.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const all = await source.suggestTenants(trimmed, includeInactive);
        if (id !== reqId.current) return;
        const lower = trimmed.toLowerCase();
        all.sort((a, b) => {
          const sa = a.name.toLowerCase().startsWith(lower) ? 0 : 1;
          const sb = b.name.toLowerCase().startsWith(lower) ? 0 : 1;
          return sa - sb || a.name.localeCompare(b.name);
        });
        setItems(all.slice(0, MAX_SUGGESTIONS));
        setTotal(all.length);
      } catch {
        if (id === reqId.current) setItems([]);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [trimmed, includeInactive, source, canSearch]);

  // Option 0 is always "all tenants containing …"; suggestions follow.
  const count = canSearch ? 1 + items.length : 0;

  function choose(index: number) {
    if (!canSearch) return;
    setOpen(false);
    if (index <= 0) {
      onSearch({ kind: 'text', text: trimmed, label: `Tenant name contains “${trimmed}”` });
    } else {
      const it = items[index - 1];
      onSearch({ kind: 'tenant', tenantId: it.id, label: it.name });
      setText(it.name);
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (count ? (a + 1) % count : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (count ? (a - 1 + count) % count : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!trimmed) onBrowse();
      else choose(open ? active : 0);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  const showList = open && canSearch;
  const optId = (i: number) => `${listId}-opt-${i}`;

  return (
    <div className={s.wrap}>
      <div className={s.field}>
        <Input
          ref={inputRef}
          className={s.input}
          style={softBorder}
          size="large"
          autoFocus={autoFocus}
          placeholder="Search tenants by name, or press Enter to list all tenants"
          value={text}
          contentBefore={<SearchRegular />}
          contentAfter={
            loading ? (
              <Spinner size="extra-tiny" />
            ) : text ? (
              <Button
                appearance="transparent"
                size="small"
                icon={<DismissRegular />}
                aria-label="Clear search text"
                onClick={() => {
                  setText('');
                  inputRef.current?.focus();
                }}
              />
            ) : undefined
          }
          onChange={(_, d) => {
            setText(d.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList ? optId(active) : undefined}
          aria-label="Search tenants"
        />
        {showList && (
          <ul className={s.list} id={listId} role="listbox" aria-label="Tenant suggestions">
            <li
              id={optId(0)}
              role="option"
              aria-selected={active === 0}
              className={mergeClasses(s.option, active === 0 && s.active)}
              onMouseEnter={() => setActive(0)}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(0);
              }}
            >
              <span className={s.icon}><SearchRegular /></span>
              <span className={mergeClasses(s.name, s.allText)}>All tenants containing “{trimmed}”</span>
              {!loading && <span className={s.meta}>{total} {total === 1 ? 'tenant' : 'tenants'}</span>}
            </li>
            {items.length > 0 && <div className={s.divider} role="presentation" />}
            {items.map((it, i) => (
              <li
                key={it.id}
                id={optId(i + 1)}
                role="option"
                aria-selected={active === i + 1}
                className={mergeClasses(s.option, active === i + 1 && s.active)}
                onMouseEnter={() => setActive(i + 1)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(i + 1);
                }}
              >
                <span className={s.icon}><PeopleRegular /></span>
                <span className={s.name}><Highlight text={it.name} term={trimmed} /></span>
                <span className={s.meta}>{it.leaseCount} {it.leaseCount === 1 ? 'lease' : 'leases'}</span>
              </li>
            ))}
            {!loading && total > items.length && (
              <div className={s.hint}>{total - items.length} more. Press Enter to see all matching tenants.</div>
            )}
            {!loading && total === 0 && <div className={s.hint}>No tenants with leases match “{trimmed}”.</div>}
          </ul>
        )}
      </div>
      <Button appearance="primary" size="large" disabled={trimmed.length === 1} onClick={() => (trimmed ? choose(0) : onBrowse())}>
        Search
      </Button>
    </div>
  );
}
