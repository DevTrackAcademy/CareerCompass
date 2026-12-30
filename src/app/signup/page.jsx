import { redirectSignedInUser } from '@/src/server/session';
import { SignUpPage } from './SignUpPage';

export const metadata = { title: 'Create an account | Career Compass' };

export default async function Page() {
  await redirectSignedInUser();
  return <SignUpPage />;
}
