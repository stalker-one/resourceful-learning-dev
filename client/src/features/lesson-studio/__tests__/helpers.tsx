import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LessonStudioApp } from '../LessonStudioApp';

/** The whole studio at a path under `/lesson-studio`, the way the app mounts it. */
export function renderStudio(path = '/lesson-studio') {
  const user = userEvent.setup();
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/lesson-studio/*" element={<LessonStudioApp />} />
        <Route path="/" element={<p>Site home</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return { user, ...view };
}
