import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** Letters-only unique suffix, because name fields only accept letters. */
export const uniqueName = (prefix: string) =>
  `${prefix}${Date.now()
    .toString()
    .split('')
    .map((digit) => 'abcdefghij'[Number(digit)])
    .join('')}`;

/** First assertion in every spec: refuse to test somebody else's server. */
export const expectThisSchool = async (page: Page) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Novahill College/);
};

/** Submits an application through the public API, exactly as the form does. */
export const submitApplicationViaApi = async (
  request: APIRequestContext,
  baseURL: string,
  firstName: string,
) => {
  await request.get('/privacy');
  const state = await request.storageState();
  const csrf = state.cookies.find((cookie) => cookie.name === 'ecom_csrf')?.value ?? '';
  const response = await request.post('/api/public/applications', {
    headers: { origin: baseURL, 'x-csrf-token': csrf },
    data: {
      entryLevel: 'JSS1',
      preferredStream: 'GENERAL',
      firstName,
      middleName: '',
      lastName: 'Okafor',
      gender: 'MALE',
      dateOfBirth: `${new Date().getUTCFullYear() - 11}-05-20`,
      previousSchool: 'Bright Stars Primary School',
      lastClassCompleted: 'Primary 5',
      guardianName: 'Mrs. Ngozi Okafor',
      guardianRelationship: 'Mother',
      guardianPhone: '0805 111 2222',
      guardianEmail: `${firstName.toLowerCase()}@example.com`,
      address: '12 Awolowo Road, Ikoyi, Lagos',
      stateOfOrigin: 'Anambra',
      medicalNotes: '',
      howHeard: 'Website',
      consent: true,
      website: '',
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return ((await response.json()) as { data: { reference: string } }).data.reference;
};
