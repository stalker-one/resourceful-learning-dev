import { useEffect, useMemo, useState } from 'react';
import { ENGLISH_HUB_CATEGORIES } from '../categories';
import { getArticles, getCategories } from '../api';
import type { EnglishHubArticle, EnglishHubCategory, EnglishHubCategoryId } from '../types';

export type HubFilter = 'all' | EnglishHubCategoryId;

export function useEnglishHub() {
  const [categories, setCategories] = useState<EnglishHubCategory[]>(ENGLISH_HUB_CATEGORIES);
  const [articles, setArticles] = useState<EnglishHubArticle[]>([]);
  const [filter, setFilter] = useState<HubFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([getCategories(), getArticles()])
      .then(([cats, list]) => {
        if (cancelled) return;
        if (cats.categories?.length) setCategories(cats.categories);
        setArticles(list.articles ?? []);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load the English hub');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    if (filter === 'all') return articles;
    return articles.filter((a) => a.category === filter);
  }, [articles, filter]);

  const rows = useMemo(() => {
    const byCat = new Map<EnglishHubCategoryId, EnglishHubArticle[]>();
    for (const article of visible) {
      const list = byCat.get(article.category) ?? [];
      list.push(article);
      byCat.set(article.category, list);
    }
    return categories
      .map((cat) => ({ category: cat, articles: byCat.get(cat.id) ?? [] }))
      .filter((row) => row.articles.length > 0);
  }, [categories, visible]);

  return { categories, articles, rows, filter, setFilter, loading, error };
}
