import { AppLoadingScreen } from './AppLoadingScreen';

/** In-layout fallback while a lazy route chunk or page fetch loads. */
export function RouteLoadingFallback() {
  return <AppLoadingScreen variant="section" />;
}
