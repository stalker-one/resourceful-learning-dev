import { useQuery } from '@tanstack/react-query';
import { useProfile } from '../profile/ProfileContext';
import { keyStageForYear, listYears, matchYear } from './curriculum';

/** The student's key stage and hub year code, from the year group chosen in onboarding. */
export function useLearnScope() {
  const { profile } = useProfile();
  const keyStage = keyStageForYear(profile.yearGroup);
  const years = useQuery({ queryKey: ['years', keyStage], queryFn: () => listYears(keyStage), staleTime: 5 * 60_000 });
  const yearGroup = years.data ? matchYear(years.data, profile.yearGroup)?.id : undefined;
  return { keyStage, yearGroup, year: profile.yearGroup, ready: years.isSuccess || years.isError, loading: years.isLoading };
}
