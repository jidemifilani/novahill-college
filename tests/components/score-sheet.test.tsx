import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ScoreSheet } from '@/app/(admin)/admin/results/sheet/score-sheet';
import type { SheetRow } from '@/app/(admin)/admin/results/sheet/use-score-sheet';

/**
 * The score sheet must never lose a score: it saves by itself, keeps what it
 * could not save on the device, and never overwrites somebody else's.
 */

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const saved = (conflicts: unknown[] = []) => json(200, { data: { saved: 1, conflicts } });

type Sent = { studentId: string; part: string; value: number | null; was: number | null };
let sent: Sent[][] = [];
let reply: () => Promise<Response> = async () => saved();

const ROWS: SheetRow[] = [
  {
    studentId: 's1',
    admissionNumber: 'NHC/1',
    name: 'Adeyemi, Tolu',
    ca1: null,
    ca2: null,
    exam: null,
  },
  {
    studentId: 's2',
    admissionNumber: 'NHC/2',
    name: 'Bello, Amina',
    ca1: 12,
    ca2: null,
    exam: null,
  },
  {
    studentId: 's3',
    admissionNumber: 'NHC/3',
    name: 'Okafor, Chidi',
    ca1: null,
    ca2: null,
    exam: null,
  },
];
const sheet = { userId: 'u1', classId: 'c1', subjectId: 'm1', termId: 't1' };
const show = (rows = ROWS, extra: Partial<Parameters<typeof ScoreSheet>[0]> = {}) =>
  render(<ScoreSheet {...sheet} rows={rows} canEdit published={false} {...extra} />);
const box = (part: string, name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `${part} for ${name}` });
const draft = () => JSON.parse(window.localStorage.getItem('nhc-scores:u1:c1:m1:t1') ?? 'null');
const all = () => sent.flat();

beforeEach(() => {
  window.localStorage.clear();
  sent = [];
  reply = async () => saved();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as { changes: Sent[] };
    sent.push(body.changes);
    return reply();
  });
  // jsdom lays nothing out: every element counts as visible, and none can scroll.
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get() {
      return (this as HTMLElement).parentElement;
    },
  });
  Element.prototype.scrollIntoView = () => undefined;
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});

describe('the score sheet', () => {
  it('saves by itself, only what changed, and says so', async () => {
    const user = userEvent.setup();
    show();
    await user.type(box('Test 1', 'Adeyemi, Tolu'), '15');
    await screen.findByText(/Saved at/, undefined, { timeout: 3000 });
    expect(all()).toEqual([{ studentId: 's1', part: 'ca1', value: 15, was: null }]);
    expect(draft()).toBeNull();
  });

  it('sends what the screen showed before, so the server can tell', async () => {
    const user = userEvent.setup();
    show();
    await user.clear(box('Test 1', 'Bello, Amina'));
    await user.type(box('Test 1', 'Bello, Amina'), '9');
    await waitFor(() => expect(all().at(-1)).toMatchObject({ value: 9, was: 12 }), {
      timeout: 3000,
    });
  });

  it('never sends an impossible score, and explains it', async () => {
    const user = userEvent.setup();
    show();
    const cell = box('Test 1', 'Adeyemi, Tolu');
    await user.type(cell, '25');
    expect(cell).toHaveAttribute('aria-invalid', 'true');
    expect(cell).toHaveAccessibleDescription('0 to 20');
    expect(screen.getByText(/1 score to correct/)).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    // The 2 on the way to 25 may have gone; the 25 never does.
    expect(all().every((change) => change.value !== 25)).toBe(true);
    expect(draft().cells['s1:ca1'].text).toBe('25');
    // Not "Everything is saved" while one still has to be corrected.
    expect(await screen.findByText('The rest is saved')).toBeInTheDocument();
    expect(screen.queryByText('Everything is saved')).toBeNull();
  });

  it('keeps scores on the device while there is no network, and sends them when it returns', async () => {
    const user = userEvent.setup();
    reply = async () => {
      throw new TypeError('Failed to fetch');
    };
    show();
    await user.type(box('Test 1', 'Adeyemi, Tolu'), '15');
    await screen.findByText(/No network. 1 score is kept on this device/, undefined, {
      timeout: 3000,
    });
    expect(draft().cells).toEqual({ 's1:ca1': { text: '15', was: null } });
    // Nothing that names the student leaves the page.
    expect(JSON.stringify(draft())).not.toContain('Adeyemi');

    reply = async () => saved();
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await screen.findByText(/Saved at/, undefined, { timeout: 3000 });
    expect(all().at(-1)).toMatchObject({ studentId: 's1', value: 15 });
    expect(draft()).toBeNull();
  });

  it('brings back what was typed before the page was closed, and saves it', async () => {
    window.localStorage.setItem(
      'nhc-scores:u1:c1:m1:t1',
      JSON.stringify({ at: Date.now(), cells: { 's3:ca2': { text: '17', was: null } } }),
    );
    show();
    await screen.findByText('Your earlier work is here');
    expect(box('Test 2', 'Okafor, Chidi')).toHaveValue('17');
    await waitFor(() =>
      expect(all()).toEqual([{ studentId: 's3', part: 'ca2', value: 17, was: null }]),
    );
  });

  it('another teacher signing in on the same device sees none of it', async () => {
    window.localStorage.setItem(
      'nhc-scores:u1:c1:m1:t1',
      JSON.stringify({ at: Date.now(), cells: { 's3:ca2': { text: '17', was: null } } }),
    );
    show(ROWS, { userId: 'u2' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(box('Test 2', 'Okafor, Chidi')).toHaveValue('');
    expect(sent).toEqual([]);
  });

  it('asks, when the score changed on the server since the draft was typed', async () => {
    window.localStorage.setItem(
      'nhc-scores:u1:c1:m1:t1',
      JSON.stringify({ at: Date.now(), cells: { 's2:ca1': { text: '8', was: null } } }),
    );
    const user = userEvent.setup();
    show();
    await screen.findByText('Somebody else changed a score');
    expect(sent).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Use theirs' }));
    expect(box('Test 1', 'Bello, Amina')).toHaveValue('12');
    expect(draft()).toBeNull();
  });

  it('ignores drafts that are old or not ours to trust', async () => {
    for (const value of [
      JSON.stringify({
        at: Date.now() - 15 * 86_400_000,
        cells: { 's3:ca2': { text: '17', was: null } },
      }),
      JSON.stringify({ at: Date.now(), cells: { 's3:ca2': { text: 17, was: 'x' } } }),
      JSON.stringify({ at: Date.now(), cells: { 'ghost:ca2': { text: '17', was: null } } }),
      'not json',
      'null',
    ]) {
      window.localStorage.setItem('nhc-scores:u1:c1:m1:t1', value);
      const { unmount } = show();
      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(box('Test 2', 'Okafor, Chidi')).toHaveValue('');
      unmount();
    }
    expect(sent).toEqual([]);
  });

  it('shows a conflict beside the student and saves nothing until it is settled', async () => {
    const user = userEvent.setup();
    reply = async () => saved([{ studentId: 's1', part: 'ca1', current: 14 }]);
    show();
    await user.type(box('Test 1', 'Adeyemi, Tolu'), '15');
    await screen.findByText('Somebody else changed a score', undefined, { timeout: 3000 });
    const count = sent.length;
    reply = async () => saved();
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(sent.length).toBe(count);
    await user.click(screen.getByRole('button', { name: 'Keep mine' }));
    await waitFor(
      () => expect(all().at(-1)).toEqual({ studentId: 's1', part: 'ca1', value: 15, was: 14 }),
      { timeout: 3000 },
    );
  });

  it('keeps what was typed when the server refuses, and says why', async () => {
    const user = userEvent.setup();
    reply = async () =>
      json(412, { error: { code: 'PRECONDITION_FAILED', message: 'Scores are locked.' } });
    show();
    await user.type(box('Test 1', 'Adeyemi, Tolu'), '15');
    await screen.findByText(/Scores are locked/, undefined, { timeout: 3000 });
    expect(box('Test 1', 'Adeyemi, Tolu')).toHaveValue('15');
    expect(draft().cells['s1:ca1'].text).toBe('15');
  });

  it('does not lose what is typed while a save is on its way', async () => {
    const user = userEvent.setup();
    let release: () => void = () => undefined;
    reply = () =>
      new Promise((resolve) => {
        release = () => resolve(saved());
      });
    show();
    await user.type(box('Test 1', 'Adeyemi, Tolu'), '1');
    await waitFor(() => expect(sent.length).toBe(1), { timeout: 3000 });
    await user.type(box('Test 1', 'Adeyemi, Tolu'), '8');
    reply = async () => saved();
    await act(async () => release());
    expect(box('Test 1', 'Adeyemi, Tolu')).toHaveValue('18');
    await waitFor(
      () => expect(all().at(-1)).toEqual({ studentId: 's1', part: 'ca1', value: 18, was: 1 }),
      { timeout: 3000 },
    );
  });

  it('Enter and the arrows move like a spreadsheet', async () => {
    const user = userEvent.setup();
    show();
    await user.click(box('Test 1', 'Adeyemi, Tolu'));
    await user.keyboard('{Enter}');
    expect(box('Test 1', 'Bello, Amina')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(box('Test 1', 'Okafor, Chidi')).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowRight}');
    expect(box('Test 2', 'Bello, Amina')).toHaveFocus();
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(box('Test 2', 'Adeyemi, Tolu')).toHaveFocus();
  });

  it('moves on by itself only when asked to, and only after a finished score', async () => {
    const user = userEvent.setup();
    show();
    await user.type(box('Exam', 'Adeyemi, Tolu'), '45');
    expect(box('Exam', 'Adeyemi, Tolu')).toHaveFocus();
    await user.click(screen.getByRole('switch', { name: 'Go to the next student by itself' }));
    await user.click(box('Exam', 'Adeyemi, Tolu'));
    await user.keyboard('5');
    expect(box('Exam', 'Adeyemi, Tolu')).toHaveFocus();
    await user.keyboard('1');
    expect(box('Exam', 'Bello, Amina')).toHaveFocus();
    await user.keyboard('7');
    expect(box('Exam', 'Okafor, Chidi')).toHaveFocus();
    // A mistake stays put.
    await user.keyboard('99');
    expect(window.localStorage.getItem('nhc-scores-auto')).toBe('1');
  });

  it('finds a student, takes the score and is ready for the next script', async () => {
    const user = userEvent.setup();
    show();
    const find = screen.getByRole('textbox', { name: 'Find a student' });
    await user.type(find, 'chidi{Enter}');
    const cell = box('Test 1', 'Okafor, Chidi');
    expect(cell).toHaveFocus();
    expect(screen.queryByText('Bello, Amina')).not.toBeInTheDocument();
    await user.keyboard('19{Enter}');
    expect(find).toHaveFocus();
    expect(find).toHaveValue('');
    expect(box('Test 1', 'Okafor, Chidi')).toHaveValue('19');
    await user.type(find, 'nobody');
    expect(screen.getByText(/No student in this class matches/)).toBeInTheDocument();
  });

  it('fills down from a pasted column', async () => {
    show();
    fireEvent.paste(box('Test 2', 'Adeyemi, Tolu'), {
      clipboardData: { getData: () => '11\n12\n13' },
    });
    expect(box('Test 2', 'Adeyemi, Tolu')).toHaveValue('11');
    expect(box('Test 2', 'Okafor, Chidi')).toHaveValue('13');
    await waitFor(() => expect(all().map((change) => change.value)).toEqual([11, 12, 13]), {
      timeout: 3000,
    });
  });

  it('shows the total and grade once all three are in', async () => {
    const user = userEvent.setup();
    show();
    await user.type(box('Test 1', 'Adeyemi, Tolu'), '18');
    await user.type(box('Test 2', 'Adeyemi, Tolu'), '17');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    await user.type(box('Exam', 'Adeyemi, Tolu'), '50');
    expect(screen.getByText('85')).toBeInTheDocument();
    expect(screen.getAllByText('A1').length).toBeGreaterThan(0);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
  });

  it('is read only once published, and for those who may only look', async () => {
    const { unmount } = show(ROWS, { published: true, canEdit: false });
    expect(box('Test 1', 'Adeyemi, Tolu')).toHaveAttribute('readonly');
    expect(screen.getByText('Published and locked')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Find a student' })).not.toBeInTheDocument();
    unmount();
    show(ROWS, { canEdit: false });
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(box('Test 1', 'Adeyemi, Tolu')).toHaveAttribute('readonly');
  });

  it('works, and says so, where the browser keeps nothing', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const user = userEvent.setup();
    show();
    await user.type(box('Test 1', 'Adeyemi, Tolu'), '15');
    expect(screen.getByText('Keep this page open')).toBeInTheDocument();
    await screen.findByText(/Saved at/, undefined, { timeout: 3000 });
  });
});
