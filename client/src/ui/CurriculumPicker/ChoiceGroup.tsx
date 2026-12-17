import type { CurriculumOption } from '../../core/curriculum';
import { SegmentedChoice } from '../SegmentedChoice/SegmentedChoice';
import { Select } from '../Select/Select';
import { subjectTone } from '../subjectTone';

type ChoiceGroupProps<Id extends string | number> = {
  label: string;
  options: CurriculumOption<Id>[];
  value?: Id;
  disabled?: boolean;
  /** Above this many options the group becomes a dropdown (real units/topics run long). */
  tileLimit?: number;
  columns?: 1 | 2 | 3 | 4;
  /** Always a dropdown, however few options there are — for a one-word choice in a tight row. */
  asSelect?: boolean;
  /** What an empty dropdown invites the reader to do. */
  placeholder?: string;
  /** Colour each tile by what its name says it is, so a subject looks like itself (#320). */
  toneByName?: boolean;
  onChange: (option: CurriculumOption<Id>) => void;
};

/**
 * One step of the curriculum cascade. Short lists are the kit's tile group (quick to scan, arrow
 * keys move the selection); longer ones — the hub has 25 units and 170 topics in a single year —
 * become a dropdown, so the form never turns into a wall of chips.
 */
export function ChoiceGroup<Id extends string | number>({
  label,
  options,
  value,
  disabled,
  tileLimit = 6,
  columns = 3,
  asSelect = false,
  placeholder,
  toneByName = false,
  onChange,
}: ChoiceGroupProps<Id>) {
  const byValue = new Map(options.map((option) => [String(option.id), option]));
  const selected = value == null ? null : String(value);

  if (asSelect || options.length > tileLimit) {
    return (
      <Select
        label={label}
        disabled={disabled}
        value={selected ?? ''}
        placeholder={placeholder ?? `Choose a ${label.toLowerCase()}`}
        options={options.map((option) => ({ value: String(option.id), label: option.name }))}
        onChange={(event) => {
          const option = byValue.get(event.target.value);
          if (option) onChange(option);
        }}
      />
    );
  }

  return (
    <SegmentedChoice
      label={label}
      columns={columns}
      value={selected}
      options={options.map((option) => ({
        value: String(option.id),
        label: option.name,
        disabled,
        tone: toneByName ? (subjectTone(option.name) ?? undefined) : undefined,
      }))}
      onChange={(next) => {
        const option = byValue.get(next);
        if (option) onChange(option);
      }}
    />
  );
}
