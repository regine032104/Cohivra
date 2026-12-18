import { isLoginLink } from '../lib/googleLogin';

// The auth gate consumes the single-use code. Don't leave it in navigation history.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return isLoginLink(path) ? '/' : path;
}
