import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { IoAdd, IoCalendar, IoDownload, IoFlame, IoSparkles, IoStar, IoTrash } from 'react-icons/io5';
import { adminMe } from '../../utils/api.js';
import {
  Avatar, Badge, Button, ButtonLink, Card, CardFooter, CardHeader, Checkbox, Container, EmptyState, Grid, IconButton,
  Input, Modal, PageHeader, ProgressBar, RadioGroup, ReassuranceCard, SegmentedChoice, Select, Skeleton, SkeletonCard,
  SkeletonGroup, SkeletonText, SplitLayout, Stat, StatusBadge, Stepper, Tabs, Textarea, Toggle, Tooltip, useToast,
} from '../index';
import styles from './gallery.module.css';

type Purpose = 'practice' | 'homework' | 'revision' | 'assessment';
type Length = '10' | '20' | '30' | 'custom';

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={styles.section}>
      <h2 id={`${id}-title`} className="text-display-sm">{title}</h2>
      <p className="mt-1 max-w-3xl text-body-sm text-ink-muted">{description}</p>
      <div className={styles.demo}>{children}</div>
    </section>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}

const SECTIONS = [
  ['buttons', 'Buttons'], ['badges', 'Badges'], ['progress', 'Progress'], ['stepper', 'Stepper'], ['choice', 'Segmented choice'],
  ['forms', 'Form fields'], ['tabs', 'Tabs'], ['overlays', 'Tooltip · Modal · Toast'], ['feedback', 'Skeleton · Empty state'],
  ['content', 'Avatar · Stat · Reassurance'], ['layout', 'Layout'],
] as const;

export default function UiGalleryPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [purpose, setPurpose] = useState<Purpose | null>('practice');
  const [length, setLength] = useState<Length | null>('20');
  const [step, setStep] = useState(1);
  const [worked, setWorked] = useState(true);
  const [answers, setAnswers] = useState(true);
  const [style, setStyle] = useState<'colourful' | 'printer' | null>('colourful');
  const [notes, setNotes] = useState('');
  const [modal, setModal] = useState(false);
  const [progress, setProgress] = useState(42);

  useEffect(() => {
    let cancelled = false;
    adminMe()
      .then((me) => { if (!cancelled && !me?.loggedIn) navigate('/admin/login', { replace: true }); })
      .catch(() => { if (!cancelled) navigate('/admin/login', { replace: true }); });
    return () => { cancelled = true; };
  }, [navigate]);

  return (
    <div className="flex min-h-screen bg-milk text-ink">
      <main className="flex-1 overflow-y-auto py-10">
        <Container size="wide">
          <PageHeader
            eyebrow="Design system"
            title="UI"
            accent="Gallery"
            subtitle="Every primitive in client/src/ui with its variants and states. Admin-only; learners never see this page."
            actions={<ButtonLink to="/admin/ui/tokens" variant="secondary">Design tokens</ButtonLink>}
          />
          <nav aria-label="Sections" className={styles.toc}>
            {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
          </nav>

          <Section id="buttons" title="Buttons" description="Primary gradient CTA, secondary, ghost, danger; three sizes; loading and disabled; icon-only.">
            <Row>
              <Button leadingIcon={<IoSparkles />}>Generate worksheet</Button>
              <Button variant="secondary">Edit options</Button>
              <Button variant="ghost">Cancel</Button>
              <Button variant="danger" leadingIcon={<IoTrash />}>Delete</Button>
            </Row>
            <Row>
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg" trailingIcon={<IoDownload />}>Large</Button>
              <Button loading>Saving</Button>
              <Button disabled>Disabled</Button>
              <IconButton label="Add subject" icon={<IoAdd />} variant="secondary" />
            </Row>
          </Section>

          <Section id="badges" title="Badges" description="Tones, dot and outline variants, plus the shared learning-status pills.">
            <Row>
              <Badge>Neutral</Badge><Badge tone="info">Info</Badge><Badge tone="success" dot>Success</Badge>
              <Badge tone="warn" dot>Warning</Badge><Badge tone="danger">Danger</Badge><Badge tone="violet" outline>Violet outline</Badge>
            </Row>
            <Row>
              <StatusBadge status="needs_attention" /><StatusBadge status="due_for_review" /><StatusBadge status="keep_it_fresh" /><StatusBadge status="coming_soon" /><StatusBadge status="new" />
            </Row>
          </Section>

          <Section id="progress" title="Progress" description="Determinate with label and value, tones, sizes, and an indeterminate bar for unknown durations.">
            <div className={styles.stack}>
              <ProgressBar value={progress} label="Generation" showValue />
              <ProgressBar value={80} tone="success" size="sm" label="Mastery" />
              <ProgressBar value={25} tone="warn" size="lg" label="Coverage" showValue />
              <ProgressBar label="Checking answers" />
              <Row><Button size="sm" variant="secondary" onClick={() => setProgress((value) => (value + 20) % 120)}>Advance</Button></Row>
            </div>
          </Section>

          <Section id="stepper" title="Stepper" description="Wizard progress. Completed steps are clickable when onSelect is provided; the current step is announced with aria-current.">
            <Stepper steps={[{ key: 'content', label: 'Content' }, { key: 'worksheet', label: 'Worksheet' }, { key: 'generate', label: 'Generate' }]} current={step} onSelect={setStep} />
            <Row>
              <Button size="sm" variant="secondary" onClick={() => setStep((value) => Math.max(0, value - 1))}>Back</Button>
              <Button size="sm" onClick={() => setStep((value) => Math.min(2, value + 1))}>Continue</Button>
            </Row>
          </Section>

          <Section id="choice" title="Segmented choice" description="Single-select tiles with optional description and icon; arrow keys move the selection; disabled tiles are skipped.">
            <div className={styles.stack}>
              <SegmentedChoice<Purpose>
                label="Purpose" hint="What is this worksheet for?" value={purpose} onChange={setPurpose} columns={4}
                options={[
                  { value: 'practice', label: 'Practice', description: 'Build your skills' },
                  { value: 'homework', label: 'Homework', description: 'Set and consolidate' },
                  { value: 'revision', label: 'Revision', description: 'Review key topics' },
                  { value: 'assessment', label: 'Assessment', description: 'Test your knowledge', disabled: true },
                ]}
              />
              <SegmentedChoice<Length>
                label="Length" hint="How long should it be?" value={length} onChange={setLength} columns={4} centered
                options={[{ value: '10', label: '10 min' }, { value: '20', label: '20 min' }, { value: '30', label: '30 min' }, { value: 'custom', label: 'Custom' }]}
              />
            </div>
          </Section>

          <Section id="forms" title="Form fields" description="Input, Textarea with counter, Select, Checkbox, RadioGroup and Toggle share one field chrome: label, hint, error, ARIA wiring.">
            <Grid min="18rem">
              <Input label="Email" hint="We never share it" placeholder="you@example.com" type="email" />
              <Input label="Password" type="password" error="At least 8 characters" required />
              <Select label="Question mix" placeholder="Choose…" defaultValue="" options={[{ value: 'rl', label: 'RL Recommended' }, { value: 'mcq', label: 'Multiple choice' }, { value: 'exam', label: 'Exam style' }]} />
              <Textarea label="Anything specific? (optional)" hint="e.g. focus on factorising" maxLength={200} value={notes} onChange={(event) => setNotes(event.target.value)} />
            </Grid>
            <Row>
              <Toggle label="Worked example" hint="Show a guided example" checked={worked} onChange={setWorked} />
              <Toggle label="Answer sheet" hint="Include full answers" checked={answers} onChange={setAnswers} />
              <Toggle label="Disabled" checked={false} onChange={() => undefined} disabled />
            </Row>
            <Row>
              <Checkbox label="Include hints" hint="A nudge under hard questions" />
              <RadioGroup label="Style" inline value={style} onChange={setStyle} options={[{ value: 'colourful', label: 'Colourful' }, { value: 'printer', label: 'Printer-friendly' }]} />
            </Row>
          </Section>

          <Section id="tabs" title="Tabs" description="Pill and underline variants; roving tabindex with arrow, Home and End keys.">
            <Tabs aria-label="Flashcard modes" tabs={[
              { value: 'flip', label: 'Flip cards', content: <p className="text-body-sm">Tap a card to flip it.</p> },
              { value: 'know', label: 'Know it / Don’t know it', content: <p className="text-body-sm">Sort cards into two piles.</p> },
              { value: 'test', label: 'Quick test', content: <p className="text-body-sm">Ten questions from the deck.</p>, disabled: true },
            ]} />
            <Tabs variant="underline" aria-label="Worksheet views" tabs={[
              { value: 'sheet', label: 'Worksheet', content: <p className="text-body-sm">Questions.</p> },
              { value: 'answers', label: 'Answers', content: <p className="text-body-sm">Answer sheet.</p> },
            ]} />
          </Section>

          <Section id="overlays" title="Tooltip · Modal · Toast" description="Tooltip on hover/focus; Modal traps focus and closes on Escape; toasts announce politely (errors as alerts).">
            <Row>
              <Tooltip content="RL picks the best mix of question types for this topic"><Button variant="secondary">Hover or focus me</Button></Tooltip>
              <Button onClick={() => setModal(true)}>Open modal</Button>
              <Button variant="secondary" onClick={() => toast.success('Worksheet saved', 'Find it under My Worksheets')}>Success toast</Button>
              <Button variant="secondary" onClick={() => toast.error('Could not generate', 'The engine is busy — try again in a minute')}>Error toast</Button>
              <Button variant="secondary" onClick={() => toast.toast({ title: 'Plan updated', description: 'Biology moved to Saturday', tone: 'info', action: { label: 'View plan', onClick: () => undefined } })}>Toast with action</Button>
            </Row>
            <Modal open={modal} onClose={() => setModal(false)} title="Delete worksheet?" description="This removes it from My Worksheets. This cannot be undone." footer={<><Button variant="ghost" onClick={() => setModal(false)}>Keep it</Button><Button variant="danger" onClick={() => { setModal(false); toast.success('Worksheet deleted'); }}>Delete</Button></>}>
              <p className="text-body-sm text-ink-muted">Quadratic Equations · Year 10 · created 2 days ago.</p>
            </Modal>
          </Section>

          <Section id="feedback" title="Skeleton · Empty state" description="Shimmer placeholders grouped under one live region; friendly empty and error states with actions.">
            <Grid min="18rem">
              <SkeletonGroup label="Loading worksheets"><SkeletonCard /></SkeletonGroup>
              <Card><SkeletonText lines={4} /><div className="mt-4 flex gap-2"><Skeleton variant="circle" /><Skeleton variant="title" /></div></Card>
              <EmptyState icon={<IoSparkles />} title="No worksheets yet" description="Create your first worksheet and it will appear here." action={<Button size="sm">Create a worksheet</Button>} />
              <EmptyState tone="error" title="Could not load worksheets" description="Check your connection and try again." action={<Button size="sm" variant="secondary">Retry</Button>} />
            </Grid>
          </Section>

          <Section id="content" title="Avatar · Stat · Reassurance card" description="Identity, big numbers and the right-rail reassurance card from the wizards.">
            <Row>
              <Avatar name="Amaan Nasir" size="sm" /><Avatar name="Amaan Nasir" /><Avatar name="Resourceful Learning" size="lg" src="/logos/logo-new.png" />
            </Row>
            <Grid min="14rem">
              <Card><Stat icon={<IoCalendar />} value="42" unit="days" label="until your first exam" hint="Consistent effort creates real results." /></Card>
              <Card><Stat icon={<IoFlame />} value="7" unit="day streak" label="Keep it going" tone="warn" /></Card>
              <Card><Stat icon={<IoStar />} value="1,240" unit="XP" label="Level 6" tone="success" align="center" /></Card>
            </Grid>
            <ReassuranceCard title="You’re in control" description="We’ll create a worksheet tailored to your choices, using curriculum-accurate content." points={['Curriculum aligned', 'Automatically checked', 'Ready to print or download']} tagline="Small steps lead to big futures." />
          </Section>

          <Section id="layout" title="Layout" description="Container widths, PageHeader, SplitLayout (main + rail, sticky on desktop) and the auto-fill Grid.">
            <SplitLayout rail={<Card variant="glass"><CardHeader title="Upcoming exams" subtitle="View all" /><p className="text-body-sm">Maths Paper 1 · 31 days</p></Card>} railWidth="18rem">
              <Card interactive tabIndex={0}>
                <CardHeader title="Maths — Quadratic Equations" subtitle="20 min · Needs attention" action={<StatusBadge status="needs_attention" />} />
                <p className="text-body-sm text-ink-muted">5 min Recall → 10 min Practice → 5 min Exam questions</p>
                <CardFooter><Button size="sm">Start</Button></CardFooter>
              </Card>
            </SplitLayout>
          </Section>
        </Container>
      </main>
    </div>
  );
}
