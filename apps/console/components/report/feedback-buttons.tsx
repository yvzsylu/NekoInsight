'use client';

import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { saveFeedback } from '@/lib/report/feedback';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

type Rating = 1 | -1;

/** Thumbs up/down for the current run, with an optional comment (report_feedback, own row via RLS). */
export function FeedbackButtons({ runId, userId, onRated }: { runId: string; userId: string; onRated?: (rating: Rating) => void }) {
  const t = useTranslations('feedback');
  const te = useTranslations('errors');
  const [rating, setRating] = useState<Rating | null>(null);
  const [comment, setComment] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void createClient().from('report_feedback').select('rating, comment').eq('run_id', runId).eq('user_id', userId).maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data) return;
        setRating(data.rating as Rating);
        setComment((data.comment as string | null) ?? '');
      });
    return () => {
      cancelled = true;
    };
  }, [runId, userId]);

  async function save(next: Rating, text: string | null) {
    if (!(await saveFeedback(createClient(), { runId, userId, rating: next, comment: text }))) {
      toast.error(te('internal'));
      return false;
    }
    return true;
  }

  const rate = async (next: Rating) => {
    setRating(next);
    if (await save(next, comment.trim() || null)) {
      onRated?.(next);
      setOpen(true);
    }
  };
  const sendComment = async () => {
    if (rating && (await save(rating, comment.trim() || null))) {
      setOpen(false);
      toast.success(t('thanks'));
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="flex items-center gap-1" role="group" aria-label={t('label')}>
          <span className="mr-1 hidden text-xs text-muted-foreground sm:inline">{t('label')}</span>
          <Button
            variant="ghost"
            size="icon"
            className={cn('size-8', rating === 1 && 'bg-success/10 text-success')}
            aria-pressed={rating === 1}
            aria-label={t('up')}
            onClick={() => void rate(1)}
          >
            <ThumbsUp className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={cn('size-8', rating === -1 && 'bg-destructive/10 text-destructive')}
            aria-pressed={rating === -1}
            aria-label={t('down')}
            onClick={() => void rate(-1)}
          >
            <ThumbsDown className="size-4" />
          </Button>
        </div>
      </PopoverAnchor>
      <PopoverContent align="end" className="w-80 space-y-3">
        <label htmlFor="feedback-comment" className="text-sm font-medium">{t('comment')}</label>
        <Textarea
          id="feedback-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('commentPlaceholder')}
          maxLength={2000}
          rows={3}
        />
        <div className="flex justify-end">
          <Button size="sm" onClick={() => void sendComment()}>{t('send')}</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
