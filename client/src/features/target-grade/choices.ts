import type { IconType } from 'react-icons';
import {
  IoBookOutline,
  IoBriefcaseOutline,
  IoCalculatorOutline,
  IoDocumentsOutline,
  IoEarthOutline,
  IoGlobeOutline,
  IoHourglassOutline,
  IoLaptopOutline,
  IoLayersOutline,
  IoPeopleOutline,
  IoSchoolOutline,
  IoTrendingUpOutline,
} from 'react-icons/io5';
import { TbAtom, TbBrain, TbDna, TbFlask, TbMicroscope } from 'react-icons/tb';
import type { Board, Qualification } from './types';

/**
 * What the course picker offers (#1212). Only boards and qualifications with verified boundary data
 * can be picked; the others are shown as Coming soon, as the brief asks.
 */
export interface QualificationChoice {
  key: Qualification | 'igcse';
  name: string;
  note: string;
  icon: IconType;
  soon?: boolean;
}

export const QUALIFICATIONS: QualificationChoice[] = [
  { key: 'gcse', name: 'GCSE', note: 'UK secondary exams', icon: IoSchoolOutline },
  { key: 'igcse', name: 'IGCSE', note: 'International GCSE', icon: IoGlobeOutline, soon: true },
  { key: 'a-level', name: 'A level', note: 'Advanced qualifications', icon: IoLayersOutline },
  { key: 'as', name: 'AS level', note: 'The first year of an A level', icon: IoDocumentsOutline },
];

export interface BoardChoice {
  key: Board | 'eduqas';
  name: string;
  soon?: boolean;
}

export const BOARDS: BoardChoice[] = [
  { key: 'aqa', name: 'AQA' },
  { key: 'edexcel', name: 'Pearson Edexcel' },
  { key: 'ocr', name: 'OCR' },
  { key: 'eduqas', name: 'Eduqas', soon: true },
];

export interface SubjectChoice {
  name: string;
  /** Words to search for, in order: the boards shorten titles ("Combined Sci: Trilogy", "English Lit a"). */
  search: string[];
  icon: IconType;
  tone: 'blue' | 'violet' | 'green' | 'red' | 'amber' | 'teal';
}

const MATHS: SubjectChoice = { name: 'Mathematics', search: ['mathematics'], icon: IoCalculatorOutline, tone: 'blue' };
const LANGUAGE: SubjectChoice = { name: 'English Language', search: ['english language'], icon: IoBookOutline, tone: 'violet' };
const LITERATURE: SubjectChoice = { name: 'English Literature', search: ['english literature', 'english lit'], icon: IoBookOutline, tone: 'violet' };
const BIOLOGY: SubjectChoice = { name: 'Biology', search: ['biology'], icon: TbDna, tone: 'green' };
const CHEMISTRY: SubjectChoice = { name: 'Chemistry', search: ['chemistry'], icon: TbFlask, tone: 'red' };
const PHYSICS: SubjectChoice = { name: 'Physics', search: ['physics'], icon: TbAtom, tone: 'amber' };

export const POPULAR: Record<Qualification, SubjectChoice[]> = {
  gcse: [
    MATHS,
    LANGUAGE,
    LITERATURE,
    BIOLOGY,
    CHEMISTRY,
    PHYSICS,
    { name: 'Combined Science', search: ['combined science', 'combined sci'], icon: TbMicroscope, tone: 'teal' },
    { name: 'Computer Science', search: ['computer science'], icon: IoLaptopOutline, tone: 'blue' },
  ],
  'a-level': [
    MATHS,
    BIOLOGY,
    CHEMISTRY,
    PHYSICS,
    { name: 'Psychology', search: ['psychology'], icon: TbBrain, tone: 'violet' },
    { name: 'Economics', search: ['economics'], icon: IoTrendingUpOutline, tone: 'green' },
    { name: 'History', search: ['history'], icon: IoHourglassOutline, tone: 'amber' },
    { name: 'Business', search: ['business'], icon: IoBriefcaseOutline, tone: 'teal' },
  ],
  as: [
    MATHS,
    BIOLOGY,
    CHEMISTRY,
    PHYSICS,
    { name: 'Psychology', search: ['psychology'], icon: TbBrain, tone: 'violet' },
    { name: 'Sociology', search: ['sociology'], icon: IoPeopleOutline, tone: 'red' },
    { name: 'Geography', search: ['geography'], icon: IoEarthOutline, tone: 'green' },
    LITERATURE,
  ],
};

/** The three things a learner can be doing, as the brief's tabs. */
export type Mode = 'prepare' | 'sat' | 'finished';
