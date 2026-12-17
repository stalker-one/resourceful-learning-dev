import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { CategoryFilter } from '../components/CategoryFilter';
import { CategoryRow } from '../components/CategoryRow';
import { HubHero } from '../components/HubHero';
import { useEnglishHub } from '../hooks/useEnglishHub';
import styles from './EnglishHubPage.module.css';

export default function EnglishHubPage() {
  const hub = useEnglishHub();

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <HubHero />

        <div className={styles.filters}>
          <CategoryFilter
            categories={hub.categories}
            value={hub.filter}
            onChange={hub.setFilter}
          />
        </div>

        {hub.error && (
          <p className={styles.banner} role="alert">
            {hub.error}
          </p>
        )}

        {hub.loading ? (
          <AppLoadingScreen variant="section" />
        ) : hub.rows.length === 0 ? (
          <p className={styles.muted}>
            Texts will appear here once they are published. Check back soon.
          </p>
        ) : (
          <div className={styles.rows}>
            {hub.rows.map(({ category, articles }) => (
              <CategoryRow key={category.id} category={category} articles={articles} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
