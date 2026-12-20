import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { MobileScreenHeader } from '../components/layout/MobileScreenHeader';
import { useUIStore } from '../stores/uiStore';
import { useMobileRouteSync } from './useMobileRouteSync';
import { useSwipeGesture } from './useSwipeGesture';

afterEach(() => {
  cleanup();
  useUIStore.setState({ mobileScreen: 'spaces', mobileStack: [] });
});

const overview = '/channels/space';
const route = `${overview}/channel`;
const chat = { screen: 'channel-chat', params: { spaceId: 'space', channelId: 'channel' } };

function Harness() {
  useMobileRouteSync();
  const navigate = useNavigate();
  const location = useLocation();
  const stack = useUIStore((s) => s.mobileStack);
  useSwipeGesture({ onSwipeRight: useUIStore.getState().popMobileScreen, enabled: stack.length > 0 });
  return (
    <>
      {stack.length > 0 && <MobileScreenHeader title="Current screen" />}
      <output data-testid="path">{location.pathname}{location.search}</output>
      <button onClick={() => navigate(route)}>Open channel link</button>
    </>
  );
}

function mount(path = overview) {
  window.history.replaceState(null, '', path);
  return render(<StrictMode><BrowserRouter><Harness /></BrowserRouter></StrictMode>);
}

function push(screen: string, params?: Record<string, string>) {
  act(() => useUIStore.getState().pushMobileScreen(screen, params));
}

function expectStack(...screens: string[]) {
  expect(useUIStore.getState().mobileStack.map((entry) => entry.screen)).toEqual(screens);
}

async function traverse(step: () => void, ...screens: string[]) {
  await act(async () => {
    const moved = new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }));
    step();
    await moved;
  });
  expectStack(...screens);
}

describe('mobile navigation history', () => {
  it('shares one entry per screen between the header, browser Back and Forward', async () => {
    const view = mount();
    const length = window.history.length;
    act(() => {
      const { pushMobileScreen } = useUIStore.getState();
      pushMobileScreen('channel-chat', chat.params);
      pushMobileScreen('members');
    });
    push('user-profile', { userId: 'member' });

    expect(window.history.length).toBe(length + 3);
    expect(view.getByTestId('path')).toHaveTextContent(route);
    await traverse(() => {
      const back = view.getByRole('button', { name: 'Back' });
      fireEvent.click(back);
      fireEvent.click(back);
    }, 'channel-chat', 'members');
    await traverse(() => window.history.back(), 'channel-chat');
    await traverse(() => useUIStore.getState().popMobileScreen());
    expect(view.getByTestId('path').textContent).toBe(overview);

    await traverse(() => window.history.go(2), 'channel-chat', 'members');
    await traverse(() => window.history.forward(), 'channel-chat', 'members', 'user-profile');
    expect(useUIStore.getState().mobileStack.at(-1)?.params).toEqual({ userId: 'member' });
  });

  it('handles a channel opened by ordinary router navigation above another screen', async () => {
    const view = mount();
    push('settings');
    const length = window.history.length;
    fireEvent.click(view.getByRole('button', { name: 'Open channel link' }));
    expect(window.history.length).toBe(length + 1);
    expectStack('settings', 'channel-chat');
    await traverse(() => window.history.back(), 'settings');
    expect(view.getByTestId('path').textContent).toBe(overview);
    await traverse(() => window.history.forward(), 'settings', 'channel-chat');
  });

  it('deduplicates repeated notifications for the same conversation', () => {
    mount();
    const params = { spaceId: '@me', channelId: 'hello world' };
    push('channel-chat', params);
    const length = window.history.length;
    push('channel-chat', params);
    expect(window.history.length).toBe(length);
    expect(window.location.pathname).toBe('/channels/@me/hello%20world');
    expectStack('channel-chat');
  });

  it('returns from a direct DM link to the DM list and restores the link on Forward', async () => {
    const view = mount('/channels/@me/dm?message=123');
    expectStack('channel-chat');
    expect(useUIStore.getState().mobileScreen).toBe('dms');
    await traverse(() => window.history.back());
    expect(view.getByTestId('path').textContent).toBe('/channels/@me');
    expect(useUIStore.getState().mobileScreen).toBe('dms');
    await traverse(() => window.history.forward(), 'channel-chat');
    expect(view.getByTestId('path').textContent).toBe('/channels/@me/dm?message=123');
  });

  it('restores a channel underneath appearance settings during the desktop-to-mobile handoff', async () => {
    push('settings-appearance');
    mount(route);
    expectStack('channel-chat', 'settings-appearance');
    await traverse(() => useUIStore.getState().popMobileScreen(), 'channel-chat');
    await traverse(() => useUIStore.getState().popMobileScreen());
  });

  it('restores the parent tab when returning from a nested screen', async () => {
    mount();
    act(() => useUIStore.getState().setMobileTab('you'));
    push('settings');
    push('settings-appearance');
    await traverse(() => window.history.go(-2));
    expect(useUIStore.getState().mobileScreen).toBe('you');
    await traverse(() => window.history.back());
    expect(useUIStore.getState().mobileScreen).toBe('spaces');
  });

  it('consumes a completed edge swipe and leaves a cancelled swipe to the browser', async () => {
    mount();
    push('settings');
    const swipe = () => {
      fireEvent.touchStart(document, { touches: [{ clientX: 5, clientY: 70 }] });
      fireEvent.touchMove(document, { touches: [{ clientX: 80, clientY: 75 }] });
    };
    swipe();
    fireEvent.touchCancel(document);
    fireEvent.touchEnd(document);
    expectStack('settings');
    swipe();
    fireEvent.touchEnd(document);
    await waitFor(() => expectStack());
  });
});
