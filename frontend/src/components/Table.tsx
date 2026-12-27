import type { ReactNode } from 'react';
import { uidOf } from '../lib/store';

export interface Row {
  key?: string;
  /** Without one the name is only text. */
  href?: string | null;
  name: ReactNode;
  cells: ReactNode[];
}

export function Table({ heads, rows }: { heads: [string, string?][]; rows: Row[] }) {
  return (
    <table>
      <thead>
        <tr>
          {heads.map(([text, className]) => (
            <th key={text} scope="col" className={className}>
              {text}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={row.key ?? row.href ?? uidOf(row)}>
            <th scope="row">
              {row.href ? <a href={row.href}>{row.name}</a> : <span className="muted">{row.name}</span>}
            </th>
            {row.cells.map((cell, i) => {
              const head = heads[i + 1][1];
              return (
                <td key={i} className={head === 'num w12' ? 'num' : head ? '' : 'long'}>
                  {cell}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
