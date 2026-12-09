import { makeStyles, tokens } from '@fluentui/react-components';

const useStyles = makeStyles({
  mark: { backgroundColor: 'transparent', color: 'inherit', fontWeight: tokens.fontWeightBold },
});

/** Bolds the part of `text` that matches `term` (case-insensitive). */
export function Highlight({ text, term }: { text: string; term?: string }) {
  const s = useStyles();
  const t = term?.trim();
  if (!t) return <>{text}</>;
  const i = text.toLowerCase().indexOf(t.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className={s.mark}>{text.slice(i, i + t.length)}</mark>
      {text.slice(i + t.length)}
    </>
  );
}
