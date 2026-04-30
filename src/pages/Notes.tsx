import { Navigate, useParams } from 'react-router-dom';

/**
 * Legacy Notes page. The old editor read note JSON only from Storage and
 * did not understand the new unified Content model (HTML in `files.body`),
 * so it would display stale or empty content for any item created or edited
 * via the new flow.
 *
 * We now redirect:
 *   /notes        → /            (home / unified content list)
 *   /notes/:id    → /c/:id       (new Content editor — accepts UUIDs)
 */
const NotesRedirect = () => {
  const { id } = useParams<{ id?: string }>();
  if (id) return <Navigate to={`/c/${id}`} replace />;
  return <Navigate to="/" replace />;
};

export default NotesRedirect;
