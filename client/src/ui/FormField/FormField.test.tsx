// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FormField, TextInput } from './FormField';

afterEach(() => cleanup());

describe('FormField', () => {
  it('associates the label and shows an error', () => {
    render(
      <FormField label="Title" htmlFor="title" error="Required">
        <TextInput id="title" invalid />
      </FormField>,
    );
    expect(screen.getByLabelText('Title')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
  });
});
