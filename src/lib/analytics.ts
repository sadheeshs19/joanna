import PostHog from 'posthog-react-native';

// Product analytics (PostHog): which screens people reach and where they stop, so the setup and
// the plans can be improved. Off until EXPO_PUBLIC_POSTHOG_KEY is set (eas.json or .env).
//
// What is sent: screen names, a few named steps (below) with small facts like the prayer kind or the
// plan's period, and the platform info PostHog adds (app version, OS, device model, country from IP).
// Never sent: names, intentions, prayer text, email, or anything typed. Session replay records a few
// sessions with all text and images masked.
const KEY = (process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '').trim();
const HOST = (process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com').trim();

export const posthog: PostHog | null = KEY
  ? new PostHog(KEY, {
      host: HOST,
      captureAppLifecycleEvents: true, // Application Installed / Opened / Backgrounded
      personProfiles: 'identified_only',
      enableSessionReplay: true,
      sessionReplayConfig: {
        sampleRate: 0.1, // about 1 in 10 sessions
        maskAllTextInputs: true, // all text and text fields
        maskAllImages: true,
        captureLog: false,
      },
    })
  : null;

/** The named steps of the funnel. */
export type Step =
  | 'setup_started'
  | 'setup_name_done'
  | 'setup_intentions_done'
  | 'sample_played'
  | 'sample_skipped'
  | 'sample_finished'
  | 'plans_shown'
  | 'plan_selected'
  | 'purchase_started'
  | 'purchase_done'
  | 'purchase_failed'
  | 'restore_done'
  | 'plans_closed'
  | 'sign_in_shown'
  | 'signed_in'
  | 'sign_in_skipped'
  | 'prayer_requested'
  | 'prayer_ready'
  | 'prayer_failed';

type Props = Record<string, string | number | boolean | null | undefined>;

export function track(step: Step, props?: Props) {
  posthog?.capture(step, props as Record<string, string | number | boolean | null>);
}

export function screen(name: string) {
  posthog?.screen(name);
}

/** Link this phone's events to the account (by its random id only, never the email). */
let identified: string | null = null;
export function identify(userId: string | null) {
  if (!posthog || userId === identified) return;
  if (userId) posthog.identify(userId);
  else posthog.reset(); // signed out: the next person on this phone starts fresh
  identified = userId;
}
