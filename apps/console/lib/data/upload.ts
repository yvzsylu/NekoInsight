'use client';

import { publicEnv } from '@/lib/env';
import { AgentError } from '@/lib/report/api';
import { createClient } from '@/lib/supabase/client';

/**
 * Uploads a file to the private `uploads` bucket with progress (Storage REST + XHR, since
 * fetch has no upload progress). Storage RLS allows this for project admins only.
 */
export async function uploadWithProgress(path: string, file: File, onProgress: (fraction: number) => void): Promise<void> {
  const { data } = await createClient().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new AgentError('unauthorized');
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${publicEnv.supabaseUrl}/storage/v1/object/uploads/${path.split('/').map(encodeURIComponent).join('/')}`);
    xhr.setRequestHeader('authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', publicEnv.supabaseKey);
    xhr.setRequestHeader('content-type', 'text/csv');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve();
      } else {
        reject(new AgentError(xhr.status === 403 || xhr.status === 401 ? 'forbidden' : xhr.status === 413 ? 'payload_too_large' : 'internal'));
      }
    };
    xhr.onerror = () => reject(new AgentError('network'));
    xhr.send(file);
  });
}
