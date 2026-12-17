import { Navigate, useParams } from 'react-router-dom';

/** `/english-hub/:slug` lands on the Overview section. */
export default function ArticleRedirectPage() {
  const { slug = '' } = useParams();
  if (!slug) return <Navigate to="/english-hub" replace />;
  return <Navigate to={`/english-hub/${slug}/overview`} replace />;
}
