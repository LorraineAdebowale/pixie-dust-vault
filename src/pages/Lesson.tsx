import { Navigate, useParams } from 'react-router-dom';

/**
 * Legacy redirect: /lessons/:slug → /c/:slug
 *
 * The Universal Content Manager replaces the old "Lesson" routing. This
 * shim preserves any links shared before the rename.
 */
const LessonRedirect = () => {
  const { slug } = useParams<{ slug: string }>();
  return <Navigate to={`/c/${slug ?? ''}`} replace />;
};

export default LessonRedirect;
