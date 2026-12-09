'use client';

import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { type SqlTokenKind, tokenizeSql } from '@/lib/report/sql-tokens';

const TOKEN_CLASS: Record<SqlTokenKind, string> = {
  keyword: 'text-primary font-medium',
  function: 'text-chart-4',
  string: 'text-success',
  number: 'text-warning',
  comment: 'text-muted-foreground italic',
  operator: 'text-muted-foreground',
  plain: '',
};

export function SqlCode({ sql }: { sql: string }) {
  const t = useTranslations('report.details');
  const tokens = useMemo(() => tokenizeSql(sql), [sql]);
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      <pre className="max-h-72 overflow-auto rounded-[10px] border border-border bg-muted/50 p-3 pr-12 font-mono text-xs leading-relaxed whitespace-pre-wrap">
        <code>
          {tokens.map((token, i) => <span key={i} className={TOKEN_CLASS[token.kind]}>{token.text}</span>)}
        </code>
      </pre>
      <Button
        variant="ghost"
        size="icon"
        className="absolute top-1.5 right-1.5 size-7"
        aria-label={copied ? t('copied') : t('copy')}
        onClick={async () => {
          await navigator.clipboard.writeText(sql);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </Button>
    </div>
  );
}
