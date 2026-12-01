'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';

import { PanelLoading } from './panel-loading';
import type { EditablePicture, SavedPicture } from './picture-types';

const PictureEditorPanel = dynamic(
  () => import('./picture-editor-panel').then((module) => module.PictureEditorPanel),
  { ssr: false, loading: () => <PanelLoading label="Loading the picture editor" /> },
);

/** The button that opens the picture editor, for a media library picture. */
export const EditPictureButton = ({
  picture,
  onSaved,
}: {
  picture: EditablePicture;
  onSaved: (saved: SavedPicture) => void;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Edit picture"
      description="The original is kept, so you can always go back to it."
      className="max-w-5xl"
      trigger={
        <Button type="button" variant="secondary" size="sm">
          Edit picture
        </Button>
      }
    >
      <div className="max-h-[76dvh] overflow-y-auto pr-1">
        <PictureEditorPanel picture={picture} onSaved={onSaved} onClose={() => setOpen(false)} />
      </div>
    </Dialog>
  );
};
