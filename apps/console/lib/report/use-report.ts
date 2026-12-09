'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { loadReportState, type ReportState } from './load';
import { isActive } from './schema';

const POLL_MS = 3000;

/**
 * Keeps a report's state live: Realtime changes on report_runs trigger a reload, and while a
 * run is active a slow poll covers missed events (e.g. a dropped websocket).
 */
export function useReport(initial: ReportState) {
  const [state, setState] = useState(initial);
  const [supabase] = useState(createClient);
  const reportId = initial.report.id;

  const reload = useCallback(async () => {
    const next = await loadReportState(supabase, reportId);
    if (next) setState(next);
  }, [supabase, reportId]);

  useEffect(() => {
    const channel = supabase
      .channel(`report-runs:${reportId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'report_runs', filter: `report_id=eq.${reportId}` }, () => {
        void reload();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, reportId, reload]);

  const active = state.run ? isActive(state.run.status) : false;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => void reload(), POLL_MS);
    return () => clearInterval(timer);
  }, [active, reload]);

  return { state, reload };
}
