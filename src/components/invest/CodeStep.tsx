import AuthenticatorCodeField from '../security/AuthenticatorCodeField';
import AuthenticatorRequiredNotice from '../security/AuthenticatorRequiredNotice';

/** The authenticator code asked before money or parts leave the member, or the app's setup. */
export default function CodeStep({ id, code, onCode, needsSetup, onReady, action }: {
  id: string; code: string; onCode: (v: string) => void; needsSetup: boolean; onReady: () => void; action: string;
}) {
  return needsSetup
    ? <AuthenticatorRequiredNotice action={action} onReady={onReady} />
    : <AuthenticatorCodeField id={id} value={code} onChange={onCode} />;
}
