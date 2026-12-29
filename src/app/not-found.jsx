import Link from 'next/link';
import { MessagePage, messageButtonClass } from '@/src/components/MessagePage';

export const metadata = { title: 'Page not found | Career Compass' };

export default function NotFound() {
  return (
    <MessagePage title="Page not found" text="This page does not exist, or your account cannot open it.">
      <Link href="/" className={messageButtonClass}>
        Go to the home page
      </Link>
    </MessagePage>
  );
}
