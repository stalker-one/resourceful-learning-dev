import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IoCalendarOutline,
  IoChatbubbleEllipsesOutline,
  IoCreateOutline,
  IoFlashOutline,
  IoGameControllerOutline,
  IoSearchOutline,
  IoTrophyOutline,
  IoRocketOutline,
  IoLocateOutline,
} from 'react-icons/io5';
import { useFeatureFlags, useViewerPlan } from '../../../core/features';
import { useSession } from '../../../core/session';
import { Card, Input, buttonClassName, cx } from '../../../ui';
import { ToolBanner } from '../../../ui/ToolBanner';
import { ToolBenefits } from '../../../ui/ToolBanner/ToolBenefits';
import { listFeatures } from '../../registry';
import type { FeatureFlagView } from '../../types';
import {
  BENEFITS,
  TOOL_CATEGORIES,
  type ToolCategory,
  type ToolViewer,
  buildToolCards,
  filterByCategory,
  groupToolCards,
  searchTools,
  toolFraming,
} from '../catalogue';
import { allowanceNote, useFreeWorksheets } from '../allowance';
import { SuggestToolModal } from '../components/SuggestToolModal';
import { ToolCard } from '../components/ToolCard';
import styles from './ToolsAndGamesPage.module.css';

const BENEFIT_ICONS: Record<string, typeof IoFlashOutline> = {
  flash: IoFlashOutline,
  target: IoLocateOutline,
  game: IoGameControllerOutline,
  trophy: IoTrophyOutline,
};

const SECTION_ICONS: Record<string, typeof IoCreateOutline> = {
  create: IoCreateOutline,
  revise: IoLocateOutline,
  plan: IoCalendarOutline,
  games: IoGameControllerOutline,
};

export function ToolsAndGamesView({
  flags,
  role,
  viewer = {},
  freeWorksheets = null,
  signedIn = false,
  onOpenSuggest,
}: {
  flags: Record<string, FeatureFlagView>;
  role?: string;
  /** The plan this viewer is on, so a tool it does not include reads as an upgrade (#563). */
  viewer?: ToolViewer;
  /** Free worksheets left this month, for the one tool that is tiered rather than gated. */
  freeWorksheets?: number | null;
  signedIn?: boolean;
  onOpenSuggest?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ToolCategory | 'all'>('all');
  const [suggestOpen, setSuggestOpen] = useState(false);

  const framing = toolFraming(role);
  const { plan, planKnown } = viewer;
  const all = useMemo(
    () => buildToolCards(flags, listFeatures(), { plan, planKnown }),
    [flags, plan, planKnown],
  );
  const matching = useMemo(
    () => searchTools(filterByCategory(all, category), query),
    [all, category, query],
  );
  const sections = groupToolCards(matching);
  const searching = query.trim().length > 0 || category !== 'all';

  return (
    <div className={styles.page}>
      {/* Pictured banner with a clear left panel for type, same shape as Worksheet Builder (#589). */}
      <ToolBanner
        className={styles.toolBanner}
        eyebrow={framing.eyebrow}
        title="Tools &"
        accent="Games"
        subtitle={framing.lead}
        image="/images/tools/main-tool-banner.png"
        clearCopy
        footer={<ToolBenefits items={BENEFITS.map((benefit) => ({ icon: BENEFIT_ICONS[benefit.icon] ?? IoFlashOutline, title: benefit.label }))} />}
      />

      <div className={styles.controls}>
        <div className={styles.search}>
          <IoSearchOutline className={styles.searchIcon} aria-hidden />
          <Input
            type="search"
            label="Search tools"
            labelHidden
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tools (e.g. worksheet, quiz, tutor…)"
            className={styles.searchInput}
          />
        </div>
        <div className={styles.filters} role="group" aria-label="Filter tools by kind">
          {TOOL_CATEGORIES.map((option) => (
            <button
              key={option.id}
              type="button"
              className={cx(styles.filter, category === option.id && styles.filterOn)}
              aria-pressed={category === option.id}
              onClick={() => setCategory(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {matching.length === 0 && (
        <p className={styles.empty} role="status">
          No tools match “{query}”. Try a subject, or clear the filter.
        </p>
      )}

      {sections.map((section) => {
        const Icon = SECTION_ICONS[section.id] ?? IoCreateOutline;
        return (
          <section
            key={section.id}
            className={cx(styles.section, styles[`section-${section.id}`])}
            aria-labelledby={`group-${section.id}`}
          >
            <div className={styles.sectionHead}>
              <span className={cx(styles.sectionIcon, styles[`icon-${section.id}`])} aria-hidden>
                <Icon />
              </span>
              <div>
                <h2 className={styles.sectionTitle} id={`group-${section.id}`}>
                  {section.label}
                </h2>
                <p className={styles.sectionBlurb}>{section.blurb}</p>
              </div>
            </div>
            <div className={styles.grid}>
              {section.cards.map((tool) => (
                <ToolCard
                  key={tool.key}
                  tool={tool}
                  assignHint={framing.assignHint}
                  note={tool.key === 'worksheet-builder' ? allowanceNote(freeWorksheets, Boolean(plan)) : undefined}
                />
              ))}
            </div>
          </section>
        );
      })}

      {!searching && (
        <Card className={styles.more} padding="lg">
          <span className={styles.moreIconTile} aria-hidden>
            <IoRocketOutline />
          </span>
          <div className={styles.moreCopy}>
            <p className={styles.moreEyebrow}>More to explore</p>
            <h2 className={styles.moreTitle}>
              New <span className={styles.moreAccentTools}>tools</span> and{' '}
              <span className={styles.moreAccentGames}>games</span> are on the way!
            </h2>
            <p className={styles.moreLead}>
              We&apos;re always adding new ways to help you learn, practise and achieve.
            </p>
          </div>
          <button
            type="button"
            className={buttonClassName({ variant: 'primary', className: styles.moreAction })}
            onClick={() => setSuggestOpen(true)}
          >
            <IoChatbubbleEllipsesOutline aria-hidden />
            Suggest a tool or game
            <span className={styles.moreActionArrow} aria-hidden>
              →
            </span>
          </button>
        </Card>
      )}

      <SuggestToolModal
        open={suggestOpen}
        onClose={() => setSuggestOpen(false)}
        signedIn={signedIn}
        onSignIn={() => onOpenSuggest?.()}
      />
    </div>
  );
}

export default function ToolsAndGamesPage() {
  const navigate = useNavigate();
  const { features, role: flagRole } = useFeatureFlags();
  const { user, status } = useSession();
  const { plan, planKnown } = useViewerPlan();
  const freeWorksheets = useFreeWorksheets(features['worksheet-builder']?.enabled === true);
  const signedIn = status === 'authenticated' && Boolean(user);
  return (
    <ToolsAndGamesView
      flags={features}
      role={user?.role ?? flagRole}
      viewer={{ plan, planKnown }}
      freeWorksheets={freeWorksheets}
      signedIn={signedIn}
      onOpenSuggest={() => navigate('/login?returnTo=/tools')}
    />
  );
}
