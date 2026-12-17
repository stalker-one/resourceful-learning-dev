/**
 * Timetable colours the teacher chooses (#1285): by class, by subject or for one lesson, each a
 * colour and a shade. Without a choice a lesson takes its subject's colour. Kept in this browser.
 */

import { subjectLook } from './subjectLook';
import type { Occurrence } from './types';

export const HUES = ['violet', 'blue', 'green', 'amber', 'pink', 'slate', 'orange', 'teal'] as const;
export type Hue = (typeof HUES)[number];

export const SHADES = ['light', 'soft', 'bold'] as const;
export type Shade = (typeof SHADES)[number];

export const HUE_LABELS: Record<Hue, string> = {
  violet: 'Purple',
  blue: 'Blue',
  green: 'Green',
  amber: 'Yellow',
  pink: 'Pink',
  slate: 'Grey',
  orange: 'Orange',
  teal: 'Teal',
};

export const SHADE_LABELS: Record<Shade, string> = { light: 'Light', soft: 'Soft', bold: 'Bold' };

export type ColourScope = 'class' | 'subject' | 'lesson';
export type ColourChoice = { hue: Hue; shade: Shade };
/** `class:<id>`, `subject:<name in lower case>` or `lesson:<slot id>`. */
export type ColourRules = Record<string, ColourChoice>;

export const ruleKey = (scope: ColourScope, id: string): string => `${scope}:${scope === 'subject' ? id.trim().toLowerCase() : id}`;

const isHue = (value: unknown): value is Hue => HUES.includes(value as Hue);
const isShade = (value: unknown): value is Shade => SHADES.includes(value as Shade);

/** The subject's own colour, at the soft shade. */
export function defaultColour(subject: string): ColourChoice {
  const hue = subjectLook(subject).colour;
  return { hue: isHue(hue) ? hue : 'violet', shade: 'soft' };
}

/** One lesson beats its class, and a class beats its subject. */
export function colourOf(item: Pick<Occurrence, 'slotId' | 'classId' | 'subject'>, rules: ColourRules): ColourChoice {
  return (
    rules[ruleKey('lesson', item.slotId)] ??
    (item.classId ? rules[ruleKey('class', item.classId)] : undefined) ??
    (item.subject ? rules[ruleKey('subject', item.subject)] : undefined) ??
    defaultColour(item.subject)
  );
}

const STORAGE_KEY = 'lessonStudio:timetableColours';

export function loadColours(): ColourRules {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object') return {};
    const rules: ColourRules = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      const choice = value as Partial<ColourChoice> | null;
      if (/^(class|subject|lesson):./.test(key) && isHue(choice?.hue) && isShade(choice?.shade)) rules[key] = { hue: choice.hue, shade: choice.shade };
    }
    return rules;
  } catch {
    return {};
  }
}

export function saveColours(rules: ColourRules): void {
  try {
    if (Object.keys(rules).length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode or a full store: the colours last until the page closes.
  }
}
