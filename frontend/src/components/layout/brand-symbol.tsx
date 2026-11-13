import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BrandSymbolProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

/**
 * Símbolo Oficial do DS Conhecimento ("Matriz em Cascata — Edição Preto Nobre & Carvão")
 * Geometria exata homologada no sistema de identidade visual corporativo Di-Santinni.
 */
export function BrandSymbol({ size = 32, className, ...props }: BrandSymbolProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      width={size}
      height={size}
      role="img"
      aria-label="Símbolo DS Conhecimento"
      className={cn('shrink-0', className)}
      {...props}
    >
      <rect x="48" y="48" width="44" height="160" rx="10" style={{ fill: 'var(--text-primary)' }} />
      <rect x="106" y="106" width="44" height="102" rx="10" style={{ fill: 'var(--text-primary)' }} />
      <rect x="164" y="150" width="44" height="58" rx="10" style={{ fill: 'var(--text-primary)' }} />
      <rect x="164" y="48" width="44" height="44" rx="10" style={{ fill: 'var(--text-secondary)' }} />
    </svg>
  );
}
