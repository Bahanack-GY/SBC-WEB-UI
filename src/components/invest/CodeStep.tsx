import AuthenticatorCodeField from '../security/AuthenticatorCodeField';
import AuthenticatorRequiredNotice from '../security/AuthenticatorRequiredNotice';
import { useAuthenticatorStatus } from '../security/authenticator';

/**
 * The authenticator code asked before money or parts leave the member, or the app's setup.
 * The setup is offered at once to a member without the app: a code field they cannot fill would
 * be a dead end. If the status cannot be read, the field shows and the server's answer decides.
 */
export default function CodeStep({ id, code, onCode, needsSetup, onReady, action }: {
  id: string; code: string; onCode: (v: string) => void; needsSetup: boolean; onReady: () => void; action: string;
}) {
  const { status, refresh } = useAuthenticatorStatus(true);
  return needsSetup || status?.enabled === false
    ? <AuthenticatorRequiredNotice action={action} onReady={() => { onReady(); void refresh(); }} />
    : <AuthenticatorCodeField id={id} value={code} onChange={onCode} />;
}
