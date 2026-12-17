import { IoAddOutline, IoFileTrayFullOutline, IoGridOutline, IoLibraryOutline, IoListOutline, IoPeopleOutline } from 'react-icons/io5';
import { Card, LinkButton, PageHeader } from '../kit';
import { SCHEME_LAYOUTS } from '../schemesLib';
import { studioPath } from '../shell/nav';
import type { SchemeLayout } from '../types';
import c from './Schemes.module.css';

const ICONS: Record<SchemeLayout, JSX.Element> = {
  'term-overview': <IoGridOutline />,
  'weekly-sequence': <IoListOutline />,
  inclusive: <IoPeopleOutline />,
};

/** Slide 22: start a scheme from a layout; saved ones are in My Schemes of Learning (#1261). */
export function SchemesPage() {
  return (
    <>
      <PageHeader
        icon={<IoLibraryOutline />}
        eyebrow="Planning"
        title="Schemes of Learning"
        subtitle="Plan a term week by week for one of your classes, then turn any week into lessons."
        actions={
          <>
            <LinkButton variant="outline" to={studioPath('my-schemes')} icon={<IoFileTrayFullOutline />}>
              My Schemes of Learning
            </LinkButton>
            <LinkButton to={studioPath('schemes/new')} icon={<IoAddOutline />}>
              Plan new SOL
            </LinkButton>
          </>
        }
      />

      <Card title="Start from a layout" icon={<IoGridOutline />}>
        <ul className={c.layouts} aria-label="Scheme layouts">
          {SCHEME_LAYOUTS.map((layout) => (
            <li key={layout.key} className={c.layout}>
              <span className={c.layoutIcon} aria-hidden="true">
                {ICONS[layout.key]}
              </span>
              <strong>{layout.name}</strong>
              <p>{layout.description}</p>
              <ul className={c.points}>
                {layout.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <LinkButton small variant="outline" to={`${studioPath('schemes/new')}?layout=${layout.key}`} aria-label={`Use the ${layout.name} layout`}>
                Use this layout
              </LinkButton>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="How it works">
        <ol className={c.how}>
          <li>
            <strong>Choose a layout</strong>
            <span>Term overview, weekly sequence or an inclusive plan.</span>
          </li>
          <li>
            <strong>Add the details</strong>
            <span>Your class, its units and topics (from the curriculum for UK classes), and the number of weeks.</span>
          </li>
          <li>
            <strong>Generate and refine</strong>
            <span>The AI plans every week. Edit or regenerate any week, then plan its lessons in one click.</span>
          </li>
        </ol>
      </Card>
    </>
  );
}
