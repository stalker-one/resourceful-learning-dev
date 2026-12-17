import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppLoadingScreen } from '../../../../components/AppLoadingScreen';
import { useCharacters } from '../../hooks/useCharacters';
import type { EnglishHubArticle, EnglishHubSection } from '../../types';
import { ComingSoonPanel } from '../ComingSoonPanel';
import { AnalysisTab } from './AnalysisTab';
import { CharacterHeader } from './CharacterHeader';
import { ExamTab } from './ExamTab';
import { JourneyTab } from './JourneyTab';
import { OverviewTab } from './OverviewTab';
import { QuotesTab } from './QuotesTab';
import { RelationshipsTab } from './RelationshipsTab';
import { isCharacterTab, type CharacterTab } from './tabs';
import styles from './Characters.module.css';

type Props = {
  article: EnglishHubArticle;
  section: EnglishHubSection;
};

export function Characters({ article, section }: Props) {
  const [params] = useSearchParams();
  const { status, error, characters, characterKey, character, quiz, completedCharacterKeys, submitQuiz } = useCharacters(
    article.slug,
    params.get('character'),
  );
  const askedTab = params.get('tab');
  const tab: CharacterTab = isCharacterTab(askedTab) ? askedTab : 'overview';

  const hrefFor = useCallback(
    (key: string, nextTab?: CharacterTab) => {
      const q = new URLSearchParams({ character: key });
      if (nextTab && nextTab !== 'overview') q.set('tab', nextTab);
      return `/english-hub/${article.slug}/characters?${q.toString()}`;
    },
    [article.slug],
  );
  const fullTextHref = useCallback(
    (sceneKey: string, mode?: 'analyse') =>
      `/english-hub/${article.slug}/full-text?scene=${encodeURIComponent(sceneKey)}${mode ? `&mode=${mode}` : ''}`,
    [article.slug],
  );

  if (status === 'loading') return <AppLoadingScreen variant="section" />;
  if (status === 'missing') {
    return <ComingSoonPanel title={section.navLabel || 'Characters'} overviewHref={`/english-hub/${article.slug}/overview`} />;
  }
  if (status === 'error') {
    return (
      <p className={styles.status} role="alert">
        {error || 'Could not load the characters.'}
      </p>
    );
  }

  const position = characters.findIndex((c) => c.key === characterKey);
  const nextCharacter = position >= 0 ? characters[position + 1] : undefined;

  return (
    <div className={styles.root}>
      {character ? (
        <>
          <CharacterHeader
            articleTitle={article.title}
            bannerUrl={section.bannerImageUrl || article.imageUrl}
            characters={characters}
            completedKeys={completedCharacterKeys}
            character={character}
            tab={tab}
            hrefFor={hrefFor}
          />
          {/* Keyed by character so each study opens on its own first relationship / journey stage. */}
          <div key={character.key} className={styles.panel}>
            {tab === 'overview' ? <OverviewTab character={character} /> : null}
            {tab === 'journey' ? <JourneyTab character={character} /> : null}
            {tab === 'quotes' ? (
              <QuotesTab
                character={character}
                fullTextHref={fullTextHref}
                practiseHref={quiz ? hrefFor(character.key, 'exam') : null}
              />
            ) : null}
            {tab === 'relationships' ? <RelationshipsTab character={character} articleSlug={article.slug} /> : null}
            {tab === 'analysis' ? <AnalysisTab character={character} /> : null}
            {tab === 'exam' ? (
              <ExamTab
                character={character}
                quiz={quiz}
                next={nextCharacter ? { name: nextCharacter.name, href: hrefFor(nextCharacter.key) } : null}
                doneHref={`/english-hub/${article.slug}/overview`}
                onSubmit={submitQuiz}
              />
            ) : null}
          </div>
        </>
      ) : error ? (
        <p className={styles.status} role="alert">
          {error}
        </p>
      ) : (
        <AppLoadingScreen variant="section" />
      )}
    </div>
  );
}
