import { IoBulbOutline, IoLayersOutline, IoPencilOutline } from 'react-icons/io5';
import type { Character } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import { StrongerAnswer } from '../study/StrongerAnswer';
import styles from './AnalysisTab.module.css';

export function AnalysisTab({ character }: { character: Character }) {
  const { insights, stronger } = character.analysis;
  if (insights.length === 0 && !stronger) {
    return <p className={shared.empty}>{character.name}’s analysis arrives with the AI import.</p>;
  }

  return (
    <div className={styles.stack}>
      {insights.length > 0 ? (
        <section className={shared.card} aria-labelledby="analysis-heading">
          <h2 id="analysis-heading" className={shared.title}>
            <IoLayersOutline aria-hidden />
            Key Analysis: Understand {character.name} More Deeply
          </h2>
          <p className={shared.lead}>Focused insights that help you write stronger, deeper answers.</p>
          <ol className={styles.insights}>
            {insights.map((insight, i) => (
              <li key={insight.title} className={styles.insight}>
                <div className={styles.art}>
                  <ArtImage src={insight.imageUrl} />
                  <h3 className={styles.insightTitle}>
                    <span className={styles.number} aria-hidden>
                      {i + 1}
                    </span>
                    {insight.title}
                  </h3>
                </div>
                <dl className={styles.rows}>
                  <div className={styles.row}>
                    <dt>
                      <IoBulbOutline aria-hidden />
                      The Big Idea
                    </dt>
                    <dd>{insight.bigIdea}</dd>
                  </div>
                  <div className={styles.row}>
                    <dt>
                      <span className={styles.glyph} aria-hidden>
                        “
                      </span>
                      Key Evidence
                    </dt>
                    <dd className={shared.quote}>“{insight.evidence}”</dd>
                  </div>
                  <div className={styles.row}>
                    <dt>
                      <IoPencilOutline aria-hidden />
                      Method
                    </dt>
                    <dd>{insight.method}</dd>
                  </div>
                  <div className={styles.row}>
                    <dt>
                      <IoLayersOutline aria-hidden />
                      Deeper Meaning
                    </dt>
                    <dd>{insight.deeperMeaning}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {stronger ? (
        <StrongerAnswer
          headingId="stronger-heading"
          title="Build a Stronger Analysis"
          lead="Turn a simple point into a more insightful, high-level analysis."
          basic={stronger.basic}
          stronger={stronger.stronger}
          why={stronger.why}
        />
      ) : null}
    </div>
  );
}
