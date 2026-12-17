import type { ReactNode } from 'react';
import {
  IoBulbOutline,
  IoCheckboxOutline,
  IoChatbubbleEllipsesOutline,
  IoCreateOutline,
  IoDocumentTextOutline,
  IoFlashOutline,
  IoGitCompareOutline,
  IoHappyOutline,
  IoImageOutline,
  IoListOutline,
  IoSchoolOutline,
  IoTrophyOutline,
} from 'react-icons/io5';

/**
 * A face for each block (#245).
 *
 * Twelve rows of grey text all look the same, and the designer is a thing you scan rather than
 * read — the icon and the group's colour are how you find the Picture Question again without
 * reading every line. The names are the engine's, so a block the renderer can draw has a face
 * here; anything unknown falls back to a document rather than a gap.
 */
export const BLOCK_ICONS: Record<string, ReactNode> = {
  title: <IoDocumentTextOutline />,
  'worked-example': <IoSchoolOutline />,
  tip: <IoBulbOutline />,
  'short-questions': <IoListOutline />,
  'picture-question': <IoImageOutline />,
  'fill-in-the-blanks': <IoCreateOutline />,
  'multiple-choice': <IoCheckboxOutline />,
  matching: <IoGitCompareOutline />,
  'word-problem': <IoChatbubbleEllipsesOutline />,
  challenge: <IoFlashOutline />,
  'well-done': <IoTrophyOutline />,
  'self-assessment': <IoHappyOutline />,
};

export const iconFor = (kind: string): ReactNode =>
  BLOCK_ICONS[kind] ?? <IoDocumentTextOutline />;
