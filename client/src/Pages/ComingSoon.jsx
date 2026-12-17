import { Link } from 'react-router-dom';
import { ComingSoonHero } from '../components/ComingSoonHero';

export default function ComingSoon() {
  return (
    <ComingSoonHero
      description="We’re putting the finishing touches on this page. Check back soon!"
      actions={
        <Link
          to="/"
          className="inline-block rounded-md bg-primary px-5 py-2 text-white shadow-sm hover:bg-primary/90"
        >
          Back to Home
        </Link>
      }
    />
  );
}
