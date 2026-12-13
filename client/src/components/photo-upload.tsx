import type { SessionUser, UploadSignature } from '@healthbooker/shared';
import { useMutation } from '@tanstack/react-query';
import { Camera } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Photo } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useConfig, useSetUser } from '@/lib/hooks';

const MAX_PHOTO_MB = 4;

/** Uploads straight to Cloudinary with a signature from our server, then saves the new address. */
async function uploadPhoto(file: File) {
  const signed = await api.post<UploadSignature>('/me/avatar-signature');
  const body = new FormData();
  body.set('file', file);
  body.set('api_key', signed.apiKey);
  body.set('timestamp', String(signed.timestamp));
  body.set('folder', signed.folder);
  body.set('public_id', signed.publicId);
  body.set('signature', signed.signature);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`, {
    method: 'POST',
    body,
  });
  if (!response.ok)
    throw new Error('The photo upload failed, so your current photo stays. Please try again.');
  const { secure_url: url } = (await response.json()) as { secure_url: string };
  return api.put<{ user: SessionUser }>('/me/avatar', { url });
}

export function PhotoSection({ user }: { user: SessionUser }) {
  const setUser = useSetUser();
  const config = useConfig();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState('');
  const upload = useMutation({
    mutationFn: uploadPhoto,
    onSuccess: ({ user: updated }) => {
      setUser(updated);
      toast.success('Photo updated');
    },
  });
  const unavailable = user.isDemo
    ? 'Demo accounts keep their photo.'
    : config.data && !config.data.uploadsEnabled
      ? 'Photo uploads aren’t set up on this server, so your current photo stays.'
      : '';

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Photo src={user.avatarUrl} name={user.name} className="size-20 rounded-full" />
      <div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose a new photo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
              setProblem(`Choose a photo smaller than ${MAX_PHOTO_MB} MB.`);
              return;
            }
            setProblem('');
            upload.mutate(file);
          }}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={Boolean(unavailable) || !config.data}
          loading={upload.isPending}
          onClick={() => input.current?.click()}
        >
          <Camera /> Change photo
        </Button>
        <p className="mt-1 text-sm text-muted" role={problem ? 'alert' : undefined}>
          {problem || unavailable || `JPG, PNG or WebP, up to ${MAX_PHOTO_MB} MB.`}
        </p>
      </div>
    </div>
  );
}
