import { useEffect } from 'react';
import { useToast } from '../../../ui';
import { useReturnToParent } from '../hooks';
import { PARENT_RETURN_OPEN, readParentReturn } from '../parentReturn';

/**
 * Headless: the account menu (and mobile drawer) fire `requestParentReturn()`.
 * No under-nav banner — Back to parent account lives with My profile / Rewards (#770).
 */
export function ParentReturnListener() {
  const returning = useReturnToParent();
  const toast = useToast();

  useEffect(() => {
    const onOpen = () => {
      if (!readParentReturn() || returning.isPending) return;
      returning.mutate(undefined, {
        onError: (err) =>
          toast.error(err instanceof Error ? err.message : 'Could not return to the parent account. Try again.'),
      });
    };
    window.addEventListener(PARENT_RETURN_OPEN, onOpen);
    return () => window.removeEventListener(PARENT_RETURN_OPEN, onOpen);
  }, [returning, toast]);

  return null;
}
