import { Link } from 'react-router-dom';
import { IoChevronForward } from 'react-icons/io5';
import { useSession } from '../../../core/session';
import { cx } from '../../../ui';
import { settingsCardsFor, settingsHubCopy, type SettingsTone } from '../catalogue';
import { SettingsChrome } from '../components/SettingsChrome';
import { SETTINGS_ICONS } from '../icons';
import styles from '../Settings.module.css';

const ICON_CLASS: Record<SettingsTone, string> = {
  violet: styles.iconViolet,
  blue: styles.iconBlue,
  green: styles.iconGreen,
  amber: styles.iconAmber,
  rose: styles.iconRose,
  pink: styles.iconPink,
  sky: styles.iconSky,
};

export default function SettingsPage() {
  const { user } = useSession();
  const copy = settingsHubCopy(user?.role);
  const cards = settingsCardsFor(user?.role);

  return (
    <SettingsChrome title="Settings" subtitle={copy.subtitle} showWho>
      <ul className={styles.list}>
        {cards.map((card) => (
          <li key={card.id}>
            <Link to={card.to} className={styles.card}>
              <span className={cx(styles.icon, ICON_CLASS[card.tone])} aria-hidden>
                {SETTINGS_ICONS[card.icon]}
              </span>
              <span className={styles.copy}>
                <span className={styles.cardTitle}>{card.title}</span>
                <span className={styles.cardBody}>{card.description}</span>
              </span>
              <IoChevronForward className={styles.chevron} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </SettingsChrome>
  );
}
