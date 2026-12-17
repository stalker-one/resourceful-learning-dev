import { useState, type FormEvent } from 'react';
import { Button } from '../../../ui';
import { FormField, TextAreaField, TextInput, SelectField } from '../../../ui/FormField/FormField';
import styles from '../Affiliates.module.css';

export type ApplyValues = {
  companyName: string;
  contactName: string;
  contactEmail: string;
  website: string;
  country: string;
  audience: string;
  audienceSize: string;
};

const EMPTY: ApplyValues = {
  companyName: '',
  contactName: '',
  contactEmail: '',
  website: '',
  country: 'United Kingdom',
  audience: '',
  audienceSize: '',
};

/** Ranges rather than a number: nobody knows their reach exactly, and a box invites a guess. */
const SIZES = ['Under 100', '100 – 1,000', '1,000 – 10,000', 'Over 10,000'];

/**
 * The application (#808).
 *
 * Only the company name is required. Everything else helps the person reviewing it and is asked
 * for in those terms — an application that is hard to fill in is an application nobody sends, and
 * we would rather read a thin one than none at all.
 */
export function ApplyForm({
  onSubmit,
  submitting,
  resubmitting,
}: {
  onSubmit: (values: ApplyValues) => void;
  submitting: boolean;
  resubmitting: boolean;
}) {
  const [values, setValues] = useState<ApplyValues>(EMPTY);
  const [touched, setTouched] = useState(false);

  const set = (key: keyof ApplyValues) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const nameMissing = touched && values.companyName.trim().length < 2;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (values.companyName.trim().length < 2) return;
    onSubmit(values);
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <FormField
        label="Company or organisation"
        htmlFor="aff-company"
        required
        error={nameMissing ? 'Tell us what you are called.' : undefined}
      >
        <TextInput
          id="aff-company"
          value={values.companyName}
          invalid={nameMissing}
          onChange={(event) => set('companyName')(event.target.value)}
          placeholder="Bright Futures Tutoring"
        />
      </FormField>

      <div className={styles.formRow}>
        <FormField label="Contact name" htmlFor="aff-contact">
          <TextInput
            id="aff-contact"
            value={values.contactName}
            onChange={(event) => set('contactName')(event.target.value)}
          />
        </FormField>
        <FormField label="Contact email" htmlFor="aff-email" hint="If it differs from your account email.">
          <TextInput
            id="aff-email"
            type="email"
            value={values.contactEmail}
            onChange={(event) => set('contactEmail')(event.target.value)}
          />
        </FormField>
      </div>

      <div className={styles.formRow}>
        <FormField label="Website or social page" htmlFor="aff-website">
          <TextInput
            id="aff-website"
            value={values.website}
            onChange={(event) => set('website')(event.target.value)}
            placeholder="https://"
          />
        </FormField>
        <FormField label="Country" htmlFor="aff-country">
          <TextInput
            id="aff-country"
            value={values.country}
            onChange={(event) => set('country')(event.target.value)}
          />
        </FormField>
      </div>

      <FormField
        label="Roughly how many people do you reach?"
        htmlFor="aff-size"
        hint="Your estimate — we treat it as one."
      >
        <SelectField
          id="aff-size"
          value={values.audienceSize}
          onChange={(event) => set('audienceSize')(event.target.value)}
        >
          <option value="">Prefer not to say</option>
          {SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </SelectField>
      </FormField>

      <FormField
        label="How will you share Resourceful Learning?"
        htmlFor="aff-audience"
        hint="Who your audience is and where you would put the link."
      >
        <TextAreaField
          id="aff-audience"
          rows={4}
          value={values.audience}
          onChange={(event) => set('audience')(event.target.value)}
        />
      </FormField>

      <div className={styles.formActions}>
        <Button type="submit" loading={submitting}>
          {resubmitting ? 'Send it again' : 'Apply to the programme'}
        </Button>
        <p className={styles.formNote}>A person reads every application. We will email you either way.</p>
      </div>
    </form>
  );
}
