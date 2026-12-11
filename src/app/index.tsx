import { Redirect } from 'expo-router';

/** The browser is the whole app; the root route simply hands over to it. */
export default function IndexRoute() {
  return <Redirect href="/browser" />;
}
