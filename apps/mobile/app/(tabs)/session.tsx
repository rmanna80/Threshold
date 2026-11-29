import { Redirect } from 'expo-router';

/** The live session now lives on the Tonight tab; this route remains for old links and notifications. */
export default function SessionRedirect() {
  return <Redirect href="/" />;
}
