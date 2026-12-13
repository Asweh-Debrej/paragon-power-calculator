import raw from './profiles/btd6-58.1.json';
import { checkProfile, type Profile } from './profile';

export * from './profile';

/** The single active rule profile. Fails closed: callers must handle `ok: false`. */
export const PROFILE_RESULT = checkProfile(raw);

export function requireProfile(): Profile {
  if (!PROFILE_RESULT.ok) throw new Error(`Rule profile invalid: ${PROFILE_RESULT.errors.join('; ')}`);
  return PROFILE_RESULT.profile;
}
