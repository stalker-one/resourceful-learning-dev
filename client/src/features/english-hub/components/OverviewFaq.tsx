import { useState } from 'react';
import { IoChevronDown, IoHelpCircleOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import styles from './OverviewFaq.module.css';

type Faq = { q: string; a: string };

type Props = {
  title: string;
  faqs: Faq[];
};

export function OverviewFaq({ title, faqs }: Props) {
  const [open, setOpen] = useState(0);

  return (
    <section className={styles.wrap} aria-labelledby="overview-faq">
      <header className={styles.head}>
        <IoHelpCircleOutline aria-hidden />
        <h2 id="overview-faq">{title}: frequently asked questions</h2>
      </header>

      <div className={styles.list}>
        {faqs.map((item, index) => {
          const expanded = open === index;
          const panelId = `overview-faq-panel-${index}`;
          return (
            <div key={item.q} className={cx(styles.item, expanded && styles.itemOpen)}>
              <button
                type="button"
                className={styles.toggle}
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setOpen(expanded ? -1 : index)}
              >
                <span>{item.q}</span>
                <IoChevronDown aria-hidden />
              </button>
              {expanded ? (
                <p id={panelId} className={styles.answer}>{item.a}</p>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
