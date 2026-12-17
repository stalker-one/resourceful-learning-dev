import { useMemo, useState, type ReactNode } from 'react';
import {
  IoAdd,
  IoReorderTwoOutline,
  IoArrowDown,
  IoArrowUp,
  IoChevronForward,
  IoClose,
  IoEyeOffOutline,
} from 'react-icons/io5';
import { Badge } from '../../../ui/Badge/Badge';
import { Button } from '../../../ui/Button/Button';
import { IconButton } from '../../../ui/IconButton/IconButton';
import { cx } from '../../../ui/cx';
import { iconFor } from './blockIcons';
import { nextBlockId, type BlockChoice, type BlockSpec } from '../api';
import styles from './BlockEditor.module.css';

/**
 * Template blocks and the worksheet layout: the two left panes of step 2 (#224, #241).
 *
 * The arrangement is the sheet (#263). One panel per placed block, in this order, and nothing
 * else — the worksheet is generated from this list, so a block that is not here is not written.
 * Taking a block out therefore takes it off the sheet; hiding it keeps it in the arrangement
 * while leaving it off this one.
 *
 * A block may be placed more than once — a *Warm up* and a *Now try these* that are both Short
 * Questions — so every row is a placing with its own id, heading, settings and picture, and the
 * palette never runs out.
 *
 * Clicking a placed block selects it; its settings open beside the layout (#242).
 */

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'questions', label: 'Questions' },
  { id: 'support', label: 'Support' },
  { id: 'fun', label: 'Fun' },
] as const;

type Tab = (typeof TABS)[number]['id'];

/** The group's colour class, so a block looks the same in the palette and in the layout (#245). */
const toneOf = (group?: string) =>
  group === 'support' || group === 'fun' ? styles[`tone-${group}`] : styles['tone-questions'];

export type BlockEditorProps = {
  catalogue: BlockSpec[];
  blocks: BlockChoice[];
  onChange: (blocks: BlockChoice[]) => void;
  /** The id of the placed block whose settings are open, if any. */
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  /**
   * The selected block's settings. They take the palette's place rather than adding a fourth
   * column, so the three panes the design asks for stay three and the preview stays in view
   * while you change the block you are looking at.
   */
  settings?: ReactNode;
  /**
   * Anything that belongs with the layout rather than beside it — the picture library (#245).
   * It goes inside the layout column so it scrolls with the blocks it attaches to, instead of
   * below the card where the pane's own `overflow: hidden` would put it out of reach.
   */
  extra?: ReactNode;
};

/** A one-line summary of what a block will do, for the row under its name. */
function summarise(block: BlockChoice): string {
  const parts: string[] = [];
  parts.push(block.source === 'static' ? 'Fixed content' : 'Follows the topic');
  if (block.columns) parts.push(`${block.columns} col`);
  if (block.span === 'full') parts.push('whole row');
  if (block.span === 'half') parts.push('half row');
  if (block.images === false) parts.push('no pictures');
  return parts.join(' · ');
}

export function BlockEditor({
  catalogue = [],
  blocks = [],
  onChange,
  selected = null,
  onSelect,
  settings,
  extra,
}: BlockEditorProps) {
  const [tab, setTab] = useState<Tab>('all');
  const [dragging, setDragging] = useState<number | null>(null);
  const byKind = useMemo(
    () => new Map(catalogue.map((block) => [block.kind, block])),
    [catalogue],
  );
  // Every block stays in the palette: one may be placed twice, so there is always something to
  // add. How many times it is already on the sheet is shown on the row instead.
  const counts = blocks.reduce<Record<string, number>>(
    (seen, block) => ({ ...seen, [block.kind]: (seen[block.kind] ?? 0) + 1 }),
    {},
  );
  const palette = catalogue.filter((block) => tab === 'all' || block.group === tab);

  const move = (index: number, by: number) => {
    const next = [...blocks];
    const target = index + by;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  /** Drop the dragged row where it was let go. The arrows do the same thing for the keyboard. */
  const drop = (to: number) => {
    if (dragging === null || dragging === to) return;
    const next = [...blocks];
    const [moved] = next.splice(dragging, 1);
    next.splice(to, 0, moved);
    setDragging(null);
    onChange(next);
  };

  const add = (kind: string) => {
    const id = nextBlockId(kind, blocks.map((block) => block.id));
    onChange([...blocks, { id, kind }]);
    onSelect?.(id);
  };

  return (
    <div className={styles.editor}>
      {settings ? (
        <section className={styles.palette} aria-label="Block settings">
          {settings}
        </section>
      ) : (
      <section className={styles.palette} aria-label="Template blocks">
        <h3 className={styles.heading}>Template blocks</h3>
        <p className={styles.hint}>Add a block to pin it to a place on the sheet.</p>
        <div className={styles.tabs} role="group" aria-label="Filter blocks">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={tab === item.id}
              className={cx(styles.tab, tab === item.id && styles.tabOn)}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <ul className={styles.paletteList}>
          {palette.map((block) => (
            <li key={block.kind}>
              <button
                type="button"
                className={cx(styles.paletteItem, toneOf(block.group))}
                onClick={() => add(block.kind)}
              >
                <span className={styles.icon} aria-hidden>{iconFor(block.kind)}</span>
                <span className={styles.paletteText}>
                  <strong>{block.label}</strong>
                  <span className={styles.paletteWhat}>{block.description}</span>
                </span>
                {counts[block.kind] ? (
                  <span className={styles.count} aria-hidden>{counts[block.kind]}</span>
                ) : null}
                <IoAdd aria-hidden />
                <span className="sr-only">
                  Add {block.label}
                  {counts[block.kind] ? ` (${counts[block.kind]} already on the sheet)` : ''}
                </span>
              </button>
            </li>
          ))}
          {palette.length === 0 && <li className={styles.empty}>No blocks in this group.</li>}
        </ul>
      </section>
      )}

      <section className={styles.layout} aria-label="Worksheet layout">
        <h3 className={styles.heading}>Worksheet layout</h3>
        <p className={styles.hint}>
          {blocks.length === 0
            ? 'Nothing placed — the sheet falls back to the order this key stage normally uses.'
            : 'The sheet is these blocks, in this order. Click one to change it; drag to reorder.'}
        </p>
        <ol className={styles.placed}>
          {blocks.map((block, index) => {
            const spec = byKind.get(block.kind);
            const name = spec?.label ?? block.kind;
            const hidden = block.show === false;
            const isOpen = selected === block.id;
            return (
              <li
                key={block.id}
                draggable
                onDragStart={() => setDragging(index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => drop(index)}
                onDragEnd={() => setDragging(null)}
                className={cx(
                  styles.row,
                  toneOf(spec?.group),
                  hidden && styles.hidden,
                  isOpen && styles.rowOn,
                  dragging === index && styles.dragging,
                )}
              >
                <span className={styles.rank} aria-hidden>{index + 1}</span>
                <span className={styles.icon} aria-hidden>{iconFor(block.kind)}</span>
                <button
                  type="button"
                  className={styles.rowOpen}
                  aria-pressed={isOpen}
                  onClick={() => onSelect?.(isOpen ? null : block.id)}
                >
                  <span className={styles.rowText}>
                    <strong className={styles.rowTitle}>{block.title || name}</strong>
                    <span className={styles.rowWhat}>{summarise(block)}</span>
                  </span>
                  {hidden && <IoEyeOffOutline aria-hidden className={styles.hiddenMark} />}
                  <IoChevronForward aria-hidden />
                  <span className="sr-only">Settings for {name}</span>
                </button>
                <span className={styles.grip} aria-hidden title="Drag to reorder">
                  <IoReorderTwoOutline />
                </span>
                <div className={styles.rowActions}>
                  <IconButton
                    label={`Move ${name} up`}
                    icon={<IoArrowUp aria-hidden />}
                    size="sm"
                    variant="ghost"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  />
                  <IconButton
                    label={`Move ${name} down`}
                    icon={<IoArrowDown aria-hidden />}
                    size="sm"
                    variant="ghost"
                    disabled={index === blocks.length - 1}
                    onClick={() => move(index, 1)}
                  />
                  <IconButton
                    label={`Take ${name} out of the arrangement`}
                    icon={<IoClose aria-hidden />}
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (selected === block.id) onSelect?.(null);
                      onChange(blocks.filter((_, i) => i !== index));
                    }}
                  />
                </div>
                {hidden && <Badge tone="neutral">Hidden</Badge>}
              </li>
            );
          })}
        </ol>
        {blocks.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onSelect?.(null);
              onChange([]);
            }}
          >
            Clear the arrangement
          </Button>
        )}
        {extra && <div className={styles.extra}>{extra}</div>}
      </section>
    </div>
  );
}
