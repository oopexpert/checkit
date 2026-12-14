import { screen } from '@testing-library/react';
import { expect } from 'vitest';

export function expectBackLinkBeforeHeading(linkName: string, headingName: string) {
  const link = screen.getByRole('link', { name: linkName });
  const heading = screen.getByRole('heading', { level: 1, name: headingName });
  expect(link.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}
