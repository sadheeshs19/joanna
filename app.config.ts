import type { ConfigContext, ExpoConfig } from 'expo/config';

// Adds Google Sign-In when its iOS client id is set in .env
// (EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=1234-abc.apps.googleusercontent.com).
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';
  const plugins = [...(config.plugins ?? [])];
  if (iosClientId) {
    const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.replace('.apps.googleusercontent.com', '')}`;
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme }]);
  }
  return { ...(config as ExpoConfig), plugins };
};
