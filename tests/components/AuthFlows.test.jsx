import { StrictMode } from 'react';
import { act, screen } from '@testing-library/react';
import { renderWithProviders } from '../mocks/renderWithProviders.jsx';
import { makeAuthValue } from '../mocks/authFixtures.js';
import { tokens } from '../../src/api/tokenStore';
import GoogleCallbackPage from '../../src/pages/Auth/GoogleCallbackPage';
import { exchangeGoogleCode } from '../../src/api/identity';

vi.mock('../../src/api/identity', () => ({ exchangeGoogleCode: vi.fn() }));

it('deduplicates Google exchange in StrictMode and discards a detached login on return', async () => {
  tokens.clear();
  const pending = Promise.withResolvers();
  exchangeGoogleCode.mockReturnValueOnce(pending.promise);
  const acceptSession = vi.fn();
  const authValue = makeAuthValue({ acceptSession });
  const callback = { code: 'C'.repeat(43) };
  sessionStorage.setItem('googleFlow', JSON.stringify({
    mode: 'LOGIN', verifier: 'v', expiresAt: new Date(Date.now() + 60000).toISOString(),
  }));
  const page = <StrictMode><GoogleCallbackPage callback={callback} /></StrictMode>;
  const first = renderWithProviders(page, { authValue });
  expect(exchangeGoogleCode).toHaveBeenCalledTimes(1);
  first.unmount();
  await act(async () => pending.resolve({
    headers: new Headers({ Authorization: 'Bearer canceled' }),
    data: { tokenType: 'Bearer', refreshToken: 'R'.repeat(43), accessTokenExpiresIn: 900,
      refreshTokenExpiresAt: new Date(Date.now() + 60000).toISOString() },
  }));
  renderWithProviders(page, { authValue });
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(acceptSession).not.toHaveBeenCalled();
  expect(tokens.getAccess()).toBeNull();
});
