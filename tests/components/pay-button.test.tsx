import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { PayButton, type PayOption } from '@/components/billing/pay-button';

/**
 * With one provider the payer gets a single button; with Paystack and
 * Flutterwave both on, they choose, and the choice is sent to the server.
 */

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const paystack: PayOption = { name: 'paystack', label: 'Paystack', mode: 'live' };
const flutterwave: PayOption = { name: 'flutterwave', label: 'Flutterwave', mode: 'test' };

describe('PayButton', () => {
  it('is one button when one provider is on', () => {
    render(
      <PayButton endpoint="/api/parent/payments" body={{ invoiceId: 'x' }} providers={[paystack]}>
        Pay ₦45,000 online
      </PayButton>,
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Pay ₦45,000 online' })).toBeInTheDocument();
  });

  it('lets the payer choose between Paystack and Flutterwave, and sends the choice', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(200, { data: { authorizationUrl: 'about:blank' } }));
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });

    render(
      <PayButton
        endpoint="/api/parent/payments"
        body={{ invoiceId: 'x' }}
        providers={[paystack, flutterwave]}
      >
        Pay ₦45,000 online
      </PayButton>,
    );
    const group = screen.getByRole('group', { name: 'Pay ₦45,000 online' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay with Paystack' })).toBeInTheDocument();
    // Test keys are labelled, so nobody mistakes a test checkout for the real one.
    await user.click(screen.getByRole('button', { name: 'Pay with Flutterwave (test mode)' }));

    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const [, init] = fetchSpy.mock.calls[0] ?? [];
    expect(JSON.parse(String(init?.body))).toEqual({ invoiceId: 'x', provider: 'flutterwave' });
    vi.unstubAllGlobals();
  });
});
