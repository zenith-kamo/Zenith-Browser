import { BrowserScreen } from '@/features/browser/browser-screen';
import { PermissionPromptSheet } from '@/features/browser/permission-prompt';
import { Toasts } from '@/features/browser/toasts';

export default function BrowserRoute() {
  return (
    <>
      <BrowserScreen />
      <Toasts />
      <PermissionPromptSheet />
    </>
  );
}
