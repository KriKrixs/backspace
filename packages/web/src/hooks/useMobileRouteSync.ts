import { useEffect, useRef } from 'react';
import { useLocation, useMatch, useNavigate, useNavigationType, type To } from 'react-router-dom';
import { bindMobileNavigation, useUIStore, type MobileNavigationState } from '../stores/uiStore';

interface MobileHistoryEntry extends MobileNavigationState {
  canGoBack: boolean;
}

export function useMobileRouteSync(): void {
  const location = useLocation();
  const action = useNavigationType();
  const navigate = useNavigate();
  const match = useMatch('/channels/:spaceId/:channelId?');
  const { spaceId, channelId } = match?.params ?? {};
  const rootPath = channelId ? location.pathname.replace(/\/[^/]+\/?$/, '') : location.pathname;
  const handled = useRef<typeof location>();
  const backPending = useRef(false);

  useEffect(() => {
    const saved: MobileHistoryEntry | undefined = location.state?.mobileNavigation;
    const root: MobileNavigationState = {
      mobileScreen: spaceId === '@me' ? 'dms' : 'spaces',
      mobileStack: [],
    };
    const write = (state: MobileHistoryEntry, to: To, replace = false) => {
      navigate(to, { replace, state: { ...location.state, mobileNavigation: state } });
    };

    if (handled.current !== location) {
      const firstLocation = !handled.current;
      handled.current = location;
      backPending.current = false;

      const current = useUIStore.getState();
      if (saved) {
        useUIStore.setState({ mobileScreen: saved.mobileScreen, mobileStack: saved.mobileStack });
      } else {
        const chat = spaceId && channelId ? { screen: 'channel-chat', params: { spaceId, channelId } } : null;
        const stack = chat && !firstLocation && action === 'PUSH' ? current.mobileStack : root.mobileStack;
        const entry: MobileHistoryEntry = {
          // The default landing route is also used before the user selects a mobile tab.
          mobileScreen: firstLocation && !chat && spaceId === '@me' ? current.mobileScreen : root.mobileScreen,
          mobileStack: chat ? [...stack, chat] : stack,
          canGoBack: action === 'PUSH',
        };

        // A direct channel link needs an overview to return to within the app.
        if (firstLocation && chat) {
          write({ ...root, canGoBack: false }, rootPath, true);
          entry.canGoBack = true;
        }
        write(entry, location, !(firstLocation && chat));
        useUIStore.setState({ mobileScreen: entry.mobileScreen, mobileStack: entry.mobileStack });
      }

      // Appearance can cross the responsive breakpoint before the shell mounts.
      if (firstLocation && current.mobileStack.length > 0) {
        const { mobileScreen, mobileStack } = useUIStore.getState();
        const staged = current.mobileStack;
        const stack = saved && staged.at(-1)?.screen === saved.mobileStack.at(-1)?.screen
          ? saved.mobileStack
          : [...mobileStack, ...staged];
        if (stack !== mobileStack) {
          write({ mobileScreen, mobileStack: stack, canGoBack: true }, location);
          useUIStore.setState({ mobileStack: stack });
        }
      }
    }

    let target: To = location;
    return bindMobileNavigation({
      open(next, to) {
        if (backPending.current) return;
        const current = useUIStore.getState();
        if (to === location.pathname && next.mobileScreen === current.mobileScreen &&
          next.mobileStack.length === 0 && current.mobileStack.length === 0) return;
        target = to ?? target;
        write({ ...next, canGoBack: true }, target);
        useUIStore.setState(next);
      },
      back() {
        if (backPending.current) return;
        backPending.current = true;
        if (saved?.canGoBack) navigate(-1);
        else write({ ...root, canGoBack: false }, rootPath, true);
      },
    });
  }, [action, channelId, location, navigate, rootPath, spaceId]);
}
