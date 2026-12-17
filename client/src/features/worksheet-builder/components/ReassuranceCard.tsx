import { IoShieldCheckmark } from 'react-icons/io5';
import { ReassuranceCard as KitReassuranceCard } from '../../../ui/ReassuranceCard/ReassuranceCard';

/** Right-rail promise, on the kit's card — the five points from the client's design (#190). */
export function ReassuranceCard() {
  return (
    <KitReassuranceCard
      icon={<IoShieldCheckmark />}
      title="RL Checked"
      description="Every worksheet is built from your curriculum and checked before you see it."
      points={[
        'Curriculum aligned',
        'Questions at the right level',
        'Answers verified',
        'Clear and age-appropriate layout',
        'Ready to print or complete online',
      ]}
      tagline="Small steps, big futures"
    />
  );
}
