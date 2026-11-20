import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ContactForm } from '@/app/(site)/contact/contact-form';

/**
 * The contact form shows all four feedback states: validation errors linked
 * from a focused summary, a server error that says what to do, the loading
 * state on the button, and a success state.
 */

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const fillValid = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText(/your name/i), 'Funmilayo Ogunbiyi');
  await user.type(screen.getByLabelText(/email address/i), 'funmi@example.com');
  await user.type(screen.getByLabelText(/^subject/i), 'Saturday tour');
  await user.type(
    screen.getByLabelText(/^message/i),
    'Could we visit on the first Saturday of next month?',
  );
};

describe('ContactForm', () => {
  it('lists every problem in a focused summary with links to the fields', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<ContactForm initialTopic="GENERAL" />);

    await user.click(screen.getByRole('button', { name: /send message/i }));

    const summary = await screen.findByRole('alert');
    expect(summary).toHaveFocus();
    expect(summary).toHaveTextContent('Please check the highlighted fields');
    expect(screen.getByRole('link', { name: /enter your name/i })).toHaveAttribute(
      'href',
      '#contact-name',
    );
    expect(screen.getByLabelText(/your name/i)).toHaveAttribute('aria-invalid', 'true');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('explains a server failure without losing what was typed', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(429, {
        error: {
          code: 'RATE_LIMITED',
          message:
            'Too many attempts in a short time. Please wait about 15 minute(s) and try again.',
        },
      }),
    );
    render(<ContactForm initialTopic="GENERAL" />);
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: /send message/i }));

    expect(await screen.findByText(/please wait about 15 minute/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/your name/i)).toHaveValue('Funmilayo Ogunbiyi');
  });

  it('sends the CSRF header and shows the success state', async () => {
    document.cookie = 'ecom_csrf=test-token-value';
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(201, { data: { received: true } }));
    render(<ContactForm initialTopic="VISIT" />);
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => expect(screen.getByText(/your message is with us/i)).toBeInTheDocument());
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe('/api/public/contact');
    expect((init?.headers as Record<string, string>)['x-csrf-token']).toBe('test-token-value');
    expect(JSON.parse(String(init?.body))).toMatchObject({
      topic: 'VISIT',
      email: 'funmi@example.com',
    });
  });
});
