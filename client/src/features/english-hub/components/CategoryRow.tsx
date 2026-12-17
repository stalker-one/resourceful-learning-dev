import { IoBookOutline } from 'react-icons/io5';
import type { EnglishHubArticle, EnglishHubCategory } from '../types';
import { ArticleCard } from './ArticleCard';
import styles from './CategoryRow.module.css';

type Props = {
  category: EnglishHubCategory;
  articles: EnglishHubArticle[];
};

export function CategoryRow({ category, articles }: Props) {
  return (
    <section className={styles.section} aria-labelledby={`hub-cat-${category.id}`}>
      <header className={styles.header}>
        <h2 id={`hub-cat-${category.id}`} className={styles.title}>
          <span className={styles.icon} aria-hidden>
            <IoBookOutline />
          </span>
          {category.label}
        </h2>
        <span className={styles.viewAll}>View all →</span>
      </header>
      <div className={styles.grid}>
        {articles.map((article) => (
          <ArticleCard key={article.id} article={article} />
        ))}
      </div>
    </section>
  );
}
