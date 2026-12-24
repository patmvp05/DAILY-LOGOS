import type { CSSProperties } from 'react';
import { cn } from '../lib/utils';

/** A book beside its chapter in huge figures; index.css (.fit) shrinks both to the width there is. */
export function BigTitle({ name, number, hero = false }: { name: string; number: number; hero?: boolean }) {
  const lengths = { '--len': name.length, '--digits': String(number).length } as CSSProperties;
  return (
    <span className={cn('fit display', hero && 'fit-hero')} style={lengths}>
      <span className="fit-name">{name}</span>{' '}
      <span className="fit-num">{number}</span>
    </span>
  );
}
