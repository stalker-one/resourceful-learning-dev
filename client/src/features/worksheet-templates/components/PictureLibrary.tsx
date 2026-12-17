import { useRef, useState } from 'react';
import { IoCloudUploadOutline, IoTrashOutline } from 'react-icons/io5';
import { Badge, Button, Input, Select, cx } from '../../../ui';
import {
  PICTURE_ALIGNS,
  PICTURE_ROLE_LABELS,
  PICTURE_ROLES,
  uploadTemplateImage,
  type BlockChoice,
  type BlockSpec,
  type PictureAlign,
  type PictureRole,
  type TemplateImage,
} from '../api';
import styles from './PictureLibrary.module.css';

/**
 * The teacher's own pictures for a template (#245).
 *
 * A KS1 sheet in the design is mostly pictures, and only some of them belong to a question — the
 * rest are a mascot, a trophy, something cheerful beside the hard one. Those are uploaded here,
 * against the template, so every worksheet built from it gets them.
 *
 * Where each one lands is the engine's call, not a position the teacher drags: the sheet's
 * content is generated per topic, so there is no fixed page to drop a picture onto. What the
 * teacher controls is what each picture is *for*, which block it belongs to if it belongs to one,
 * and how it sits. The engine spreads the rest, one per block, seeded so a reprint is identical.
 */

const ALIGN_LABELS: Record<PictureAlign, string> = {
  auto: 'Wherever it fits',
  left: 'Left of the heading',
  right: 'Right of the heading',
  centre: 'Centred',
};

export type PictureLibraryProps = {
  images: TemplateImage[];
  catalogue: BlockSpec[];
  /** The blocks on the sheet, so a picture can be given to one of them (#264). */
  blocks?: BlockChoice[];
  onChange: (images: TemplateImage[]) => void;
};

export function PictureLibrary({
  images = [],
  catalogue = [],
  blocks = [],
  onChange,
}: PictureLibraryProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = (index: number, part: Partial<TemplateImage>) =>
    onChange(images.map((image, i) => (i === index ? { ...image, ...part } : image)));

  const labelOf = new Map(catalogue.map((block) => [block.kind, block.label]));
  // One entry per placed block, not per kind: the same block may be on the sheet twice, and a
  // picture belongs to one of them (#263). Numbered where a kind repeats, so the two are telling
  // apart in the list the way they are on the sheet.
  const seen: Record<string, number> = {};
  const choices = blocks.map((block) => {
    seen[block.kind] = (seen[block.kind] ?? 0) + 1;
    const name = block.title || labelOf.get(block.kind) || block.kind;
    const repeats = blocks.filter((other) => other.kind === block.kind).length > 1;
    return {
      value: block.id,
      label: repeats && !block.title ? `${name} (${seen[block.kind]})` : name,
    };
  });

  /** A picture pinned before blocks could repeat named a kind; that means the first of them. */
  const pinOf = (image: TemplateImage): string =>
    image.blockId ?? blocks.find((block) => block.kind === image.blockKind)?.id ?? '';

  const addFiles = async (files: FileList) => {
    setBusy(true);
    setError(null);
    const added: TemplateImage[] = [];
    try {
      // One at a time: a teacher picking eight at once should not have one failure lose the lot.
      for (const file of Array.from(files)) {
        const { url } = await uploadTemplateImage(file);
        added.push({ url, alt: file.name.replace(/\.[a-z0-9]+$/i, '') });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That picture would not upload');
    } finally {
      if (added.length > 0) onChange([...images, ...added]);
      setBusy(false);
    }
  };

  return (
    <section className={styles.library} aria-label="Worksheet pictures">
      <div className={styles.head}>
        <div>
          <h3 className={styles.heading}>Pictures</h3>
          <p className={styles.hint}>
            Added to every worksheet from this template, spread across the sheet.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          leadingIcon={<IoCloudUploadOutline />}
          loading={busy}
          onClick={() => fileRef.current?.click()}
        >
          Add pictures
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className={styles.file}
          aria-label="Upload pictures for this template"
          onChange={(event) => {
            const files = event.target.files;
            if (files && files.length > 0) void addFiles(files);
            event.target.value = '';
          }}
        />
      </div>

      {error && <p className={styles.error} role="status">{error}</p>}

      {images.length === 0 ? (
        <p className={styles.empty}>
          No pictures yet. At KS1 and KS2 a few go a long way — a mascot, something to count, a
          trophy for the end.
        </p>
      ) : (
        <ul className={styles.grid}>
          {images.map((image, index) => (
            <li key={`${image.url}-${index}`} className={styles.card}>
              <div className={styles.thumbRow}>
                <img className={styles.thumb} src={image.url} alt="" />
                <div className={styles.thumbSide}>
                  {image.role === 'mascot' && <Badge tone="violet">Corner</Badge>}
                  <Button
                    size="sm"
                    variant="ghost"
                    leadingIcon={<IoTrashOutline />}
                    onClick={() => onChange(images.filter((_, i) => i !== index))}
                  >
                    Remove
                  </Button>
                </div>
              </div>

              <Input
                label="Description"
                hint="Read aloud by a screen reader; leave blank if it is purely decorative"
                value={image.alt ?? ''}
                onChange={(event) => patch(index, { alt: event.target.value || undefined })}
              />
              <Select
                label="What it is for"
                value={image.role ?? 'decoration'}
                options={PICTURE_ROLES.map((role) => ({
                  value: role,
                  label: PICTURE_ROLE_LABELS[role as PictureRole],
                }))}
                onChange={(event) => patch(index, { role: event.target.value as PictureRole })}
              />
              {image.role !== 'mascot' && (
                <>
                  <Select
                    label="Which block"
                    hint={
                      choices.length
                        ? 'Leave on Anywhere to let the sheet spread them out'
                        : 'Place a block on the sheet first to give a picture to one'
                    }
                    value={pinOf(image)}
                    options={[{ value: '', label: 'Anywhere' }, ...choices]}
                    onChange={(event) =>
                      patch(index, {
                        blockId: event.target.value || undefined,
                        // The old kind pin would otherwise keep overruling the new choice.
                        blockKind: undefined,
                      })
                    }
                  />
                  <Select
                    label="How it sits"
                    value={image.align ?? 'auto'}
                    options={PICTURE_ALIGNS.map((align) => ({
                      value: align,
                      label: ALIGN_LABELS[align as PictureAlign],
                    }))}
                    onChange={(event) =>
                      patch(index, { align: event.target.value as PictureAlign })
                    }
                  />
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {images.length > 0 && (
        <p className={cx(styles.hint, styles.foot)}>
          {`${images.length} picture${images.length === 1 ? '' : 's'}. The sheet places them one to a block, in the same order every time it prints.`}
        </p>
      )}
    </section>
  );
}
