import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { IoCheckmarkCircle, IoPersonCircleOutline, IoSaveOutline } from 'react-icons/io5';
import { getProfile, saveProfile } from '../api';
import { Button, Card, Field, Loading, Notice, PageHeader } from '../kit';
import { COUNTRIES, HUB_CURRICULUM, OTHER_CURRICULA, errorText } from '../lib';
import { useStudio } from '../shell/studioState';
import s from '../styles/studio.module.css';
import type { CurriculumKind, PaperSize, PlanningLayout, ProfileInput, TeachingProfile } from '../types';
import p from './Profile.module.css';

const LAYOUTS: Array<{ key: PlanningLayout; title: string; text: string }> = [
  { key: 'quick', title: 'Quick', text: 'The essentials on one page: goal, sequence and check for understanding.' },
  { key: 'standard', title: 'Standard', text: 'Starter, main activities and plenary with resources and differentiation.' },
  { key: 'detailed', title: 'Detailed', text: 'Everything, plus a teacher script, misconceptions and assessment answers.' },
];

function zones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  try {
    const all = intl.supportedValuesOf?.('timeZone');
    if (all && all.length > 0) return all;
  } catch {
    // Older browsers: fall through to the common list.
  }
  return ['Europe/London', 'Asia/Dubai', 'Asia/Riyadh', 'Asia/Qatar', 'Asia/Karachi', 'Asia/Kolkata', 'America/New_York', 'Australia/Sydney'];
}

function toInput(profile: TeachingProfile): ProfileInput {
  const { saved: _saved, ...rest } = profile;
  return rest;
}

export function ProfilePage() {
  const { setProfile } = useStudio();
  const [form, setForm] = useState<ProfileInput | null>(null);
  const [customCurriculum, setCustomCurriculum] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const timezones = useMemo(zones, []);

  useEffect(() => {
    getProfile()
      .then((profile) => {
        setForm(toInput(profile));
        setCustomCurriculum(profile.curriculumKind === 'other' && !OTHER_CURRICULA.includes(profile.curriculumName));
      })
      .catch((err: unknown) => setError(errorText(err, 'We could not load your profile.')));
  }, []);

  if (!form) return error ? <Notice tone="error">{error}</Notice> : <Loading label="Loading your profile" lines={6} />;

  const update = <K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) => {
    setSaved(false);
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const setKind = (kind: CurriculumKind) => {
    update('curriculumKind', kind);
    if (kind === 'hub') update('curriculumName', HUB_CURRICULUM);
    else if (form.curriculumName === HUB_CURRICULUM) update('curriculumName', OTHER_CURRICULA[0] ?? '');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (form.curriculumKind === 'other' && form.curriculumName.trim().length < 2) {
      setError('Name the curriculum you teach.');
      return;
    }
    setSaving(true);
    try {
      const next = await saveProfile({ ...form, defaultDuration: Number(form.defaultDuration) });
      setProfile(next);
      setForm(toInput(next));
      setSaved(true);
    } catch (err) {
      setError(errorText(err, 'We could not save your profile.'));
    } finally {
      setSaving(false);
    }
  };

  const curriculumSelect = customCurriculum ? 'custom' : form.curriculumName;

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        icon={<IoPersonCircleOutline />}
        title="My Teaching Profile"
        subtitle="Set this once. Every class, lesson and scheme of learning starts from it."
        actions={
          <Button type="submit" disabled={saving} icon={<IoSaveOutline aria-hidden="true" />}>
            {saving ? 'Saving…' : 'Save profile'}
          </Button>
        }
      />

      {error ? <div className={p.gap}><Notice tone="error">{error}</Notice></div> : null}
      {saved ? (
        <div className={p.gap}>
          <Notice>
            <IoCheckmarkCircle aria-hidden="true" /> Profile saved. New lessons will use these settings.
          </Notice>
        </div>
      ) : null}

      <div className={p.layout}>
        <Card title="Where you teach">
          <div className={s.formGrid}>
            <Field label="School or workspace name" htmlFor="ls-school" hint="Shown in your sidebar. Leave blank for a private workspace.">
              <input id="ls-school" className={s.input} value={form.schoolName} maxLength={80} onChange={(e) => update('schoolName', e.target.value)} />
            </Field>
            <Field label="Country" htmlFor="ls-country" required>
              <select id="ls-country" className={s.select} value={form.country} onChange={(e) => update('country', e.target.value)}>
                {(COUNTRIES.includes(form.country) ? COUNTRIES : [form.country, ...COUNTRIES]).map((country) => (
                  <option key={country} value={country}>{country}</option>
                ))}
              </select>
            </Field>
            <Field label="Time zone" htmlFor="ls-zone" required hint="Your timetable and Today page follow this clock.">
              <select id="ls-zone" className={s.select} value={form.timezone} onChange={(e) => update('timezone', e.target.value)}>
                {(timezones.includes(form.timezone) ? timezones : [form.timezone, ...timezones]).map((zone) => (
                  <option key={zone} value={zone}>{zone.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </Field>
            <Field label="Paper size" htmlFor="ls-paper" required>
              <select id="ls-paper" className={s.select} value={form.paperSize} onChange={(e) => update('paperSize', e.target.value as PaperSize)}>
                <option value="A4">A4</option>
                <option value="Letter">US Letter</option>
              </select>
            </Field>
          </div>
        </Card>

        <Card title="Curriculum">
          <div className={p.choices} role="radiogroup" aria-label="Which curriculum do you teach?">
            <label className={p.choice}>
              <input type="radio" name="ls-curriculum" checked={form.curriculumKind === 'hub'} onChange={() => setKind('hub')} />
              <span>
                <strong>{HUB_CURRICULUM}</strong>
                <span>Subjects, units and topics come straight from the Resource Hub.</span>
              </span>
            </label>
            <label className={p.choice}>
              <input type="radio" name="ls-curriculum" checked={form.curriculumKind === 'other'} onChange={() => setKind('other')} />
              <span>
                <strong>Another curriculum</strong>
                <span>The AI aligns lessons to it and marks any standards it suggests for you to check.</span>
              </span>
            </label>
          </div>
          {form.curriculumKind === 'other' ? (
            <div className={`${s.formGrid} ${p.gapTop}`}>
              <Field label="Curriculum" htmlFor="ls-curriculum-name" required>
                <select
                  id="ls-curriculum-name"
                  className={s.select}
                  value={curriculumSelect}
                  onChange={(e) => {
                    if (e.target.value === 'custom') {
                      setCustomCurriculum(true);
                      update('curriculumName', '');
                    } else {
                      setCustomCurriculum(false);
                      update('curriculumName', e.target.value);
                    }
                  }}
                >
                  {OTHER_CURRICULA.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                  <option value="custom">Another (type its name)</option>
                </select>
              </Field>
              {customCurriculum ? (
                <Field label="Curriculum name" htmlFor="ls-curriculum-custom" required>
                  <input id="ls-curriculum-custom" className={s.input} value={form.curriculumName} maxLength={80} onChange={(e) => update('curriculumName', e.target.value)} />
                </Field>
              ) : null}
            </div>
          ) : null}
        </Card>

        <Card title="Planning defaults" className={p.wide}>
          <div className={s.formGrid}>
            <Field label="Typical lesson length (minutes)" htmlFor="ls-duration" required hint="Prefilled on every new class and lesson; you can change it each time.">
              <input
                id="ls-duration"
                className={s.input}
                type="number"
                min={20}
                max={180}
                step={5}
                value={form.defaultDuration}
                onChange={(e) => update('defaultDuration', Number(e.target.value))}
              />
            </Field>
          </div>
          <p className={`${s.label} ${p.gapTop}`} id="ls-layout-label">Default planning layout</p>
          <div className={p.layouts} role="radiogroup" aria-labelledby="ls-layout-label">
            {LAYOUTS.map((layout) => (
              <label key={layout.key} className={p.layoutCard}>
                <input type="radio" name="ls-layout" checked={form.planningLayout === layout.key} onChange={() => update('planningLayout', layout.key)} />
                <strong>{layout.title}</strong>
                <span>{layout.text}</span>
              </label>
            ))}
          </div>
        </Card>
      </div>
    </form>
  );
}

export default ProfilePage;
