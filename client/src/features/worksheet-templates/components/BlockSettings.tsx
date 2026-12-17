import { IoCloseOutline } from 'react-icons/io5';
import { Badge, IconButton, Input, Select, Textarea, Toggle } from '../../../ui';
import type { CurriculumOption } from '../../../core/curriculum';
import {
  BLOCK_COLOURS,
  BLOCK_COLOUR_LABELS,
  type BlockChoice,
  type BlockColour,
  type BlockSpec,
} from '../api';
import styles from './BlockSettings.module.css';

/**
 * What one block on the sheet does (#242).
 *
 * The school controls the frame, not the content: where the content comes from, how wide it sits,
 * whether it may carry pictures, and which accent it prints in. It cannot edit the questions, the
 * difficulty or the marks — those are the generator and the curriculum, and a school retyping them
 * by hand is exactly how a sheet stops matching the topic it claims to cover.
 *
 * The hook is the interesting part. A **dynamic** block is the point of the tool: it is generated
 * for whichever key stage, year, subject and topic the learner picked, so one template serves every
 * lesson. A **static** block is content written once — a house-style tip, a standing challenge —
 * and the generator leaves it alone.
 */

export type BlockSettingsProps = {
  block: BlockChoice;
  spec?: BlockSpec;
  subjects: CurriculumOption<number>[];
  onChange: (patch: Partial<BlockChoice>) => void;
  onClose: () => void;
};

export function BlockSettings({ block, spec, subjects, onChange, onClose }: BlockSettingsProps) {
  const source = block.source ?? 'dynamic';
  const isStatic = source === 'static';

  return (
    <div className={styles.panel}>
      <header className={styles.head}>
        <div>
          <h4 className={styles.title}>{spec?.label ?? block.kind}</h4>
          {spec && <p className={styles.what}>{spec.description}</p>}
        </div>
        <IconButton
          label="Close block settings"
          icon={<IoCloseOutline aria-hidden />}
          size="sm"
          variant="ghost"
          onClick={onClose}
        />
      </header>

      <div className={styles.group}>
        <Select
          label="Where the content comes from"
          value={source}
          options={[
            { value: 'dynamic', label: 'Generated for the chosen topic' },
            { value: 'static', label: 'Fixed content I write here' },
          ]}
          onChange={(event) =>
            onChange({ source: event.target.value as BlockChoice['source'] })
          }
        />

        {isStatic ? (
          <Textarea
            label="Content"
            rows={4}
            placeholder="Read the question twice before you answer."
            hint="Printed on every sheet that uses this template, word for word."
            value={block.content ?? ''}
            onChange={(event) => onChange({ content: event.target.value || undefined })}
          />
        ) : (
          <>
            <p className={styles.note}>
              This block follows the learner&apos;s choice. Narrow it below only if it should stay
              on one subject however the rest of the sheet is set.
            </p>
            <Select
              label="Subject"
              hint="Leave on Follow the sheet unless this block must differ"
              value={block.subjectId == null ? '' : String(block.subjectId)}
              options={[
                { value: '', label: 'Follow the sheet' },
                ...subjects.map((subject) => ({
                  value: String(subject.id),
                  label: subject.name,
                })),
              ]}
              onChange={(event) =>
                onChange({
                  subjectId: event.target.value === '' ? null : Number(event.target.value),
                })
              }
            />
          </>
        )}
      </div>

      <div className={styles.group}>
        <h5 className={styles.groupTitle}>How it looks</h5>
        <Input
          label="Heading"
          placeholder={spec?.label ?? ''}
          value={block.title ?? ''}
          onChange={(event) => onChange({ title: event.target.value || undefined })}
        />
        <Select
          label="Width on the sheet"
          value={block.span ?? ''}
          options={[
            { value: '', label: 'Fit the content' },
            { value: 'half', label: 'Half the row' },
            { value: 'full', label: 'The whole row' },
          ]}
          onChange={(event) =>
            onChange({ span: (event.target.value || undefined) as BlockChoice['span'] })
          }
        />
        <Select
          label="Columns inside the block"
          value={block.columns == null ? '' : String(block.columns)}
          options={[
            { value: '', label: 'Follow the sheet' },
            { value: '1', label: 'One column' },
            { value: '2', label: 'Two columns' },
            { value: '3', label: 'Three columns' },
          ]}
          onChange={(event) =>
            onChange({
              columns:
                event.target.value === ''
                  ? undefined
                  : (Number(event.target.value) as NonNullable<BlockChoice['columns']>),
            })
          }
        />
        <Select
          label="Colour"
          value={block.colour ?? 'default'}
          options={BLOCK_COLOURS.map((colour) => ({
            value: colour,
            label: BLOCK_COLOUR_LABELS[colour],
          }))}
          onChange={(event) =>
            onChange({
              colour:
                event.target.value === 'default'
                  ? undefined
                  : (event.target.value as BlockColour),
            })
          }
        />
        {/* Three meanings, so three choices (#324). "Always" is what makes a word problem carry
            a picture of the situation it describes; it used to be a two-state toggle that could
            only say "not here". */}
        <Select
          label="Pictures"
          hint="Shapes, counters, diagrams and charts, drawn to fit the question"
          value={block.images === true ? 'always' : block.images === false ? 'never' : 'auto'}
          options={[
            { value: 'auto', label: 'When the question needs one' },
            { value: 'always', label: 'Always — one on every question' },
            { value: 'never', label: 'Never' },
          ]}
          onChange={(event) =>
            onChange({
              images:
                event.target.value === 'always'
                  ? true
                  : event.target.value === 'never'
                    ? false
                    : undefined,
            })
          }
        />
      </div>

      <div className={styles.group}>
        <h5 className={styles.groupTitle}>On the sheet</h5>
        <Toggle
          label="Printed"
          hint="Turn off to keep the block here but leave it off the sheet"
          checked={block.show !== false}
          onChange={(next) => onChange({ show: next ? undefined : false })}
        />
        {block.show === false && <Badge tone="neutral">Hidden</Badge>}
      </div>
    </div>
  );
}
