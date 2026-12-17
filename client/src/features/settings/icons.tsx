import type { ReactNode } from 'react';
import {
  IoCardOutline,
  IoLockClosedOutline,
  IoNotificationsOutline,
  IoOptionsOutline,
  IoPeopleOutline,
  IoPersonOutline,
  IoRibbonOutline,
  IoSchoolOutline,
  IoShareSocialOutline,
  IoShieldCheckmarkOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import type { SettingsIcon } from './catalogue';

export const SETTINGS_ICONS: Record<SettingsIcon, ReactNode> = {
  person: <IoPersonOutline />,
  lock: <IoLockClosedOutline />,
  people: <IoPeopleOutline />,
  trophy: <IoTrophyOutline />,
  bell: <IoNotificationsOutline />,
  sliders: <IoOptionsOutline />,
  children: <IoPeopleOutline />,
  target: <IoRibbonOutline />,
  shield: <IoShieldCheckmarkOutline />,
  card: <IoCardOutline />,
  school: <IoSchoolOutline />,
  share: <IoShareSocialOutline />,
};
